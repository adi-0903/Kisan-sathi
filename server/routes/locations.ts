import { Router } from "express";
import { dataLimiter } from "../middleware/rateLimiter";
import { getFallbackDistricts, getFallbackTehsils, getFallbackPincodes, STATES_OF_INDIA } from "../services/fallbacks";

const router = Router();

function toTitleCase(str: string): string {
  if (!str) return "";
  return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

router.get("/states", dataLimiter, (req, res) => {
  res.json(STATES_OF_INDIA);
});

router.get("/districts", dataLimiter, async (req, res) => {
  const { state } = req.query;
  if (!state || typeof state !== "string") {
    return res.status(400).json({ error: "State parameter is required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackDistricts(state));
    }
    const uppercaseState = state.toUpperCase();
    const url = `https://api.data.gov.in/resource/61766b26-1c17-47b3-81c5-0c84166fcd97?api-key=${apiKey}&format=json&filters[statename]=${encodeURIComponent(uppercaseState)}&limit=1000`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = await response.json();
    if (data && data.records && data.records.length > 0) {
      const districts = new Set<string>();
      data.records.forEach((r: any) => {
        if (r.districtname && r.districtname !== "NA" && r.districtname !== "Null") {
          districts.add(toTitleCase(r.districtname));
        }
      });
      return res.json(Array.from(districts).sort());
    }
    return res.json(getFallbackDistricts(state));
  } catch (err) {
    console.error("data.gov.in districts fetch failed, using fallback:", err);
    return res.json(getFallbackDistricts(state));
  }
});

router.get("/cities-tehsils", dataLimiter, async (req, res) => {
  const { state, district } = req.query;
  if (!state || typeof state !== "string") {
    return res.status(400).json({ error: "State parameter is required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
    }
    const uppercaseState = state.toUpperCase();
    let url = `https://api.data.gov.in/resource/61766b26-1c17-47b3-81c5-0c84166fcd97?api-key=${apiKey}&format=json&filters[statename]=${encodeURIComponent(uppercaseState)}&limit=1000`;
    if (district && typeof district === "string") {
      url += `&filters[districtname]=${encodeURIComponent(district.toUpperCase())}`;
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = await response.json();
    if (data && data.records && data.records.length > 0) {
      const tehsils = new Set<string>();
      data.records.forEach((r: any) => {
        const taluk = r.taluk || r.districtname;
        if (taluk && taluk !== "NA" && taluk !== "Null") {
          tehsils.add(toTitleCase(taluk));
        }
      });
      return res.json(Array.from(tehsils).sort());
    }
    return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
  } catch (err) {
    console.error("data.gov.in tehsils fetch failed, using fallback:", err);
    return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
  }
});

router.get("/pincodes", dataLimiter, async (req, res) => {
  const { state, district, city } = req.query;
  if (!state || !city || typeof state !== "string" || typeof city !== "string") {
    return res.status(400).json({ error: "State and city parameters are required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackPincodes(state, city));
    }
    const uppercaseState = state.toUpperCase();
    const uppercaseCity = city.toUpperCase();
    let url = `https://api.data.gov.in/resource/61766b26-1c17-47b3-81c5-0c84166fcd97?api-key=${apiKey}&format=json&filters[statename]=${encodeURIComponent(uppercaseState)}&filters[taluk]=${encodeURIComponent(uppercaseCity)}&limit=200`;
    if (district && typeof district === "string") {
      url += `&filters[districtname]=${encodeURIComponent(district.toUpperCase())}`;
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = await response.json();
    if (data && data.records && data.records.length > 0) {
      const pincodes = new Set<string>();
      data.records.forEach((r: any) => {
        if (r.pincode) {
          pincodes.add(r.pincode.toString());
        }
      });
      return res.json(Array.from(pincodes).sort());
    }
    return res.json(getFallbackPincodes(state, city));
  } catch (err) {
    console.error("data.gov.in pincodes fetch failed, using fallback:", err);
    return res.json(getFallbackPincodes(state, city));
  }
});

const pincodeCache = new Map<string, { records: any[]; timestamp: number }>();
const PINCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

router.get("/lookup-pincode", dataLimiter, async (req, res) => {
  const raw = typeof req.query.pincode === "string" ? req.query.pincode.replace(/\D/g, "") : "";
  if (raw.length !== 6) {
    return res.status(400).json({ error: "A valid 6-digit Pincode is required" });
  }

  const cached = pincodeCache.get(raw);
  if (cached && Date.now() - cached.timestamp < PINCODE_CACHE_TTL_MS) {
    return res.json(cached.records);
  }

  let records: any[] = [];

  // 1. India Post (full village/post-office list; short timeout because foreign cloud IPs like Render often time out)
  try {
    const response = await fetchWithTimeout(`https://api.postalpincode.in/pincode/${raw}`, {}, 3500);
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data[0]?.PostOffice?.length > 0) {
        records = data[0].PostOffice.map((po: any) => ({
          state: po.State,
          district: po.District,
          city: po.Taluk && po.Taluk !== "NA" ? po.Taluk : po.District,
          village: po.Name,
          pincode: po.Pincode,
        }));
      }
    }
  } catch (err: any) {
    console.warn(`[pincode] postalpincode.in unavailable for ${raw} (${err?.name || "ERR"}), using fallback.`);
  }

  // 2. OpenStreetMap Nominatim (works reliably from cloud hosts like Render; returns state, district, tehsil)
  if (records.length === 0) {
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?postalcode=${raw}&country=India&format=json&addressdetails=1`;
      const response = await fetchWithTimeout(
        nomUrl,
        { headers: { "User-Agent": "KisanSaathi/1.0 (pincode lookup)" } },
        4500
      );
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          records = data
            .map((entry: any) => {
              const addr = entry?.address || {};
              const state = addr.state || "";
              const district = addr.state_district || addr.county || addr.city || addr.town || "";
              const city = addr.city || addr.town || addr.county || district;
              const village = addr.village || addr.suburb || addr.neighbourhood || addr.town || city || district;
              if (!state && !district) return null;
              return {
                state,
                district: String(district).replace(/\s+District$/i, "").trim(),
                city: String(city).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+Tahsil$/i, "").trim(),
                village: String(village).trim(),
                pincode: raw,
              };
            })
            .filter(Boolean);
        }
      }
    } catch (err: any) {
      console.warn(`[pincode] Nominatim unavailable for ${raw} (${err?.name || "ERR"}), trying OpenWeather.`);
    }
  }

  // 3. OpenWeather Zip + Reverse Geocoding (guaranteed cloud reliability when OPENWEATHER_API_KEY is set)
  if (records.length === 0 && process.env.OPENWEATHER_API_KEY) {
    try {
      const apiKey = process.env.OPENWEATHER_API_KEY;
      const zipRes = await fetchWithTimeout(
        `https://api.openweathermap.org/geo/1.0/zip?zip=${raw},IN&appid=${apiKey}`,
        {},
        4500
      );
      if (zipRes.ok) {
        const zipData = (await zipRes.json()) as { name?: string; lat?: number; lon?: number };
        let state = "";
        let name = zipData?.name || "";
        if (typeof zipData?.lat === "number" && typeof zipData?.lon === "number") {
          const revRes = await fetchWithTimeout(
            `https://api.openweathermap.org/geo/1.0/reverse?lat=${zipData.lat}&lon=${zipData.lon}&limit=1&appid=${apiKey}`,
            {},
            4500
          );
          if (revRes.ok) {
            const revData = (await revRes.json()) as Array<{ state?: string; name?: string }>;
            if (Array.isArray(revData) && revData[0]) {
              state = revData[0].state || "";
              name = name || revData[0].name || "";
            }
          }
        }
        if (state || name) {
          records = [
            {
              state,
              district: name,
              city: name,
              village: name,
              pincode: raw,
            },
          ];
        }
      }
    } catch (err: any) {
      console.warn(`[pincode] OpenWeather zip lookup failed for ${raw} (${err?.name || "ERR"}).`);
    }
  }

  if (records.length > 0) {
    pincodeCache.set(raw, { records, timestamp: Date.now() });
    return res.json(records);
  }

  return res.json([]);
});

export default router;
