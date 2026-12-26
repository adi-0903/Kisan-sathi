import { Router } from "express";
import { locationLookupLimiters, locationStaticLimiters, pincodeLimiters } from "../middleware/rateLimiter";
import { validateQuery } from "../middleware/validate";
import {
  citiesTehsilsQuerySchema,
  districtsQuerySchema,
  emptyQuerySchema,
  lookupPincodeQuerySchema,
  pincodesQuerySchema,
} from "../validation/schemas";
import { getFallbackDistricts, getFallbackTehsils, getFallbackPincodes, STATES_OF_INDIA } from "../services/fallbacks";
import { asyncHandler, safeExternalFetch } from "../utils/security";
import { generateErrorId, logServerError, logWarn } from "../utils/logger";

const router = Router();

interface DataGovLocationRecord {
  districtname?: string;
  taluk?: string;
  pincode?: string | number;
}

interface PostalRecord {
  state: string;
  district: string;
  city: string;
  village: string;
  pincode: string;
}

interface IndiaPostOffice {
  State?: string;
  District?: string;
  Taluk?: string;
  Name?: string;
  Pincode?: string;
}

interface NominatimEntry {
  address?: {
    state?: string;
    state_district?: string;
    county?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    neighbourhood?: string;
  };
}

const PINCODE_RESOURCE_URL = "https://api.data.gov.in/resource/61766b26-1c17-47b3-81c5-0c84166fcd97";

function toTitleCase(str: string): string {
  if (!str) return "";
  return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

router.get("/states", ...locationStaticLimiters, validateQuery(emptyQuerySchema), (req, res) => {
  res.json(STATES_OF_INDIA);
});

router.get("/districts", ...locationLookupLimiters, validateQuery(districtsQuerySchema), asyncHandler(async (req, res) => {
  const { state } = req.query;
  if (!state || typeof state !== "string") {
    return res.status(400).json({ error: "State parameter is required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackDistricts(state));
    }
    const url = new URL(PINCODE_RESOURCE_URL);
    url.searchParams.set("api-key", apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("filters[statename]", state.toUpperCase());
    url.searchParams.set("limit", "1000");
    const response = await safeExternalFetch(url.toString());
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = (await response.json()) as { records?: DataGovLocationRecord[] };
    if (Array.isArray(data.records) && data.records.length > 0) {
      const districts = new Set<string>();
      data.records.forEach((r) => {
        if (r.districtname && r.districtname !== "NA" && r.districtname !== "Null") {
          districts.add(toTitleCase(r.districtname));
        }
      });
      return res.json(Array.from(districts).sort());
    }
    return res.json(getFallbackDistricts(state));
  } catch (err) {
    logServerError(generateErrorId(), "locations.districts", err);
    return res.json(getFallbackDistricts(state));
  }
}));

router.get("/cities-tehsils", ...locationLookupLimiters, validateQuery(citiesTehsilsQuerySchema), asyncHandler(async (req, res) => {
  const { state, district } = req.query;
  if (!state || typeof state !== "string") {
    return res.status(400).json({ error: "State parameter is required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
    }
    const url = new URL(PINCODE_RESOURCE_URL);
    url.searchParams.set("api-key", apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("filters[statename]", state.toUpperCase());
    url.searchParams.set("limit", "1000");
    if (district && typeof district === "string") {
      url.searchParams.set("filters[districtname]", district.toUpperCase());
    }
    const response = await safeExternalFetch(url.toString());
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = (await response.json()) as { records?: DataGovLocationRecord[] };
    if (Array.isArray(data.records) && data.records.length > 0) {
      const tehsils = new Set<string>();
      data.records.forEach((r) => {
        const taluk = r.taluk || r.districtname;
        if (taluk && taluk !== "NA" && taluk !== "Null") {
          tehsils.add(toTitleCase(taluk));
        }
      });
      return res.json(Array.from(tehsils).sort());
    }
    return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
  } catch (err) {
    logServerError(generateErrorId(), "locations.tehsils", err);
    return res.json(getFallbackTehsils(state, typeof district === "string" ? district : undefined));
  }
}));

router.get("/pincodes", ...locationLookupLimiters, validateQuery(pincodesQuerySchema), asyncHandler(async (req, res) => {
  const { state, district, city } = req.query;
  if (!state || !city || typeof state !== "string" || typeof city !== "string") {
    return res.status(400).json({ error: "State and city parameters are required" });
  }
  try {
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      return res.json(getFallbackPincodes(state, city));
    }
    const url = new URL(PINCODE_RESOURCE_URL);
    url.searchParams.set("api-key", apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("filters[statename]", state.toUpperCase());
    url.searchParams.set("filters[taluk]", city.toUpperCase());
    url.searchParams.set("limit", "200");
    if (district && typeof district === "string") {
      url.searchParams.set("filters[districtname]", district.toUpperCase());
    }
    const response = await safeExternalFetch(url.toString());
    if (!response.ok) {
      throw new Error(`data.gov.in returned status ${response.status}`);
    }
    const data = (await response.json()) as { records?: DataGovLocationRecord[] };
    if (Array.isArray(data.records) && data.records.length > 0) {
      const pincodes = new Set<string>();
      data.records.forEach((r) => {
        if (r.pincode) {
          pincodes.add(r.pincode.toString());
        }
      });
      return res.json(Array.from(pincodes).sort());
    }
    return res.json(getFallbackPincodes(state, city));
  } catch (err) {
    logServerError(generateErrorId(), "locations.pincodes", err);
    return res.json(getFallbackPincodes(state, city));
  }
}));

const pincodeCache = new Map<string, { records: PostalRecord[]; timestamp: number }>();
const PINCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    return await safeExternalFetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

router.get("/lookup-pincode", ...pincodeLimiters, validateQuery(lookupPincodeQuerySchema), asyncHandler(async (req, res) => {
  const raw = typeof req.query.pincode === "string" ? req.query.pincode.replace(/\D/g, "") : "";
  if (raw.length !== 6) {
    return res.status(400).json({ error: "A valid 6-digit Pincode is required" });
  }

  const cached = pincodeCache.get(raw);
  if (cached && Date.now() - cached.timestamp < PINCODE_CACHE_TTL_MS) {
    return res.json(cached.records);
  }

  let records: PostalRecord[] = [];

  // 1. India Post (full village/post-office list; short timeout because foreign cloud IPs like Render often time out)
  try {
    const postUrl = `https://api.postalpincode.in/pincode/${encodeURIComponent(raw)}`;
    const response = await fetchWithTimeout(postUrl, {}, 3500);
    if (response.ok) {
      const data = (await response.json()) as Array<{ PostOffice?: IndiaPostOffice[] }>;
      if (Array.isArray(data) && Array.isArray(data[0]?.PostOffice) && data[0].PostOffice.length > 0) {
        records = data[0].PostOffice.map((po) => {
          const district = po.District || "";
          return {
            state: po.State || "",
            district,
            city: po.Taluk && po.Taluk !== "NA" ? po.Taluk : district,
            village: po.Name || "",
            pincode: po.Pincode || raw,
          };
        });
      }
    }
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : "ERR";
    logWarn("locations.pincode", `postalpincode.in unavailable (${errName}), using fallback.`);
  }

  // 2. OpenStreetMap Nominatim (works reliably from cloud hosts like Render; returns state, district, tehsil)
  if (records.length === 0) {
    try {
      const nomUrl = new URL("https://nominatim.openstreetmap.org/search");
      nomUrl.searchParams.set("postalcode", raw);
      nomUrl.searchParams.set("country", "India");
      nomUrl.searchParams.set("format", "json");
      nomUrl.searchParams.set("addressdetails", "1");
      const response = await fetchWithTimeout(
        nomUrl.toString(),
        { headers: { "User-Agent": "KisanSaathi/1.0 (pincode lookup)" } },
        4500
      );
      if (response.ok) {
        const data = (await response.json()) as NominatimEntry[];
        if (Array.isArray(data) && data.length > 0) {
          records = data
            .map((entry): PostalRecord | null => {
              const addr = entry.address || {};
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
            .filter((item): item is PostalRecord => item !== null);
        }
      }
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : "ERR";
      logWarn("locations.pincode", `Nominatim unavailable (${errName}), trying OpenWeather.`);
    }
  }

  // 3. OpenWeather Zip + Reverse Geocoding (guaranteed cloud reliability when OPENWEATHER_API_KEY is set)
  if (records.length === 0 && process.env.OPENWEATHER_API_KEY) {
    try {
      const apiKey = process.env.OPENWEATHER_API_KEY;
      const zipUrl = new URL("https://api.openweathermap.org/geo/1.0/zip");
      zipUrl.searchParams.set("zip", `${raw},IN`);
      zipUrl.searchParams.set("appid", apiKey);
      const zipRes = await fetchWithTimeout(zipUrl.toString(), {}, 4500);
      if (zipRes.ok) {
        const zipData = (await zipRes.json()) as { name?: string; lat?: number; lon?: number };
        let state = "";
        let name = zipData.name || "";
        if (typeof zipData.lat === "number" && typeof zipData.lon === "number") {
          const revUrl = new URL("https://api.openweathermap.org/geo/1.0/reverse");
          revUrl.searchParams.set("lat", String(zipData.lat));
          revUrl.searchParams.set("lon", String(zipData.lon));
          revUrl.searchParams.set("limit", "1");
          revUrl.searchParams.set("appid", apiKey);
          const revRes = await fetchWithTimeout(revUrl.toString(), {}, 4500);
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
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : "ERR";
      logWarn("locations.pincode", `OpenWeather zip lookup failed (${errName}).`);
    }
  }

  if (records.length > 0) {
    pincodeCache.set(raw, { records, timestamp: Date.now() });
    return res.json(records);
  }

  return res.json([]);
}));

export default router;
