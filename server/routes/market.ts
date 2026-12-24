import { Router } from "express";
import { dataLimiter } from "../middleware/rateLimiter";
import { createErrorResponse } from "../utils/errors";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData } from "../../src/db/schema.js";

const router = Router();

interface CacheEntry {
  data: unknown[];
  timestamp: number;
}

interface StoredPriceRecord {
  price: number;
  date: string;
  prevPrice?: number;
  prevDate?: string;
}

const marketCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function normalizeState(raw?: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  return s && s.length <= 60 ? s : "Punjab";
}

function toISODateKey(arrivalDate?: string): string {
  if (!arrivalDate) return new Date().toISOString().slice(0, 10);
  // Agmarknet returns DD/MM/YYYY
  const m = arrivalDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return arrivalDate;
}

router.get("/", dataLimiter, async (req, res) => {
  try {
    const state = normalizeState(req.query.state);
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      console.warn("DATAGOVIN_API_KEY missing - returning sample market prices.");
      return res.json([
        { crop: "Wheat", today: 2275, minPrice: 2240, maxPrice: 2300, yesterday: 2250, change: 1.11, mandi: "Khanna", district: "Ludhiana", state: "Punjab", variety: "FAQ", grade: "Grade A", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
        { crop: "Rice (Paddy)", today: 2203, minPrice: 2180, maxPrice: 2220, yesterday: 2203, change: 0, mandi: "Ludhiana", district: "Ludhiana", state: "Punjab", variety: "PR-126", grade: "FAQ", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
        { crop: "Maize", today: 2090, minPrice: 2050, maxPrice: 2120, yesterday: 2110, change: -0.95, mandi: "Jalandhar", district: "Jalandhar", state: "Punjab", variety: "Hybrid", grade: "FAQ", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
        { crop: "Potato", today: 850, minPrice: 800, maxPrice: 920, yesterday: 830, change: 2.41, mandi: "Amritsar", district: "Amritsar", state: "Punjab", variety: "Local", grade: "Medium", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
        { crop: "Mustard", today: 5650, minPrice: 5580, maxPrice: 5710, yesterday: 5600, change: 0.89, mandi: "Patiala", district: "Patiala", state: "Punjab", variety: "Other", grade: "FAQ", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
        { crop: "Cotton", today: 6620, minPrice: 6550, maxPrice: 6700, yesterday: 6700, change: -1.19, mandi: "Bathinda", district: "Bathinda", state: "Punjab", variety: "Medium", grade: "FAQ", arrivalDate: new Date().toLocaleDateString("en-IN"), isSample: true },
      ]);
    }

    const cacheKey = state.toLowerCase();
    const now = Date.now();
    const cached = marketCache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS && req.query.refresh !== "true") {
      return res.json(cached.data);
    }

    const params = new URLSearchParams({
      "api-key": apiKey,
      format: "json",
      limit: "50",
      "filters[state.keyword]": state,
    });
    const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params.toString()}`;
    const response = await fetch(url);

    if (!response.ok) {
      res.status(response.status).json(createErrorResponse(`Market API Error: ${response.statusText}`, "BAD_GATEWAY"));
      return;
    }

    const parsedData = (await response.json()) as { records?: Array<Record<string, unknown>> };
    const records = Array.isArray(parsedData?.records) ? parsedData.records : [];

    // Load date-aware price history from DB (v2 key prevents legacy bad baselines like Cauliflower -72%)
    const historyDocId = `market_cache:history_v2_${cacheKey}`;
    let history: Record<string, StoredPriceRecord> = {};
    try {
      const [row] = await db.select().from(appData).where(eq(appData.id, historyDocId));
      if (row) {
        const parsed = JSON.parse(row.data);
        if (parsed && typeof parsed === "object") {
          history = parsed;
        }
      }
    } catch (err) {
      console.error("Failed to load mandi price history from DB", err);
    }

    const seenLots = new Set<string>();
    const formatted: Array<Record<string, unknown>> = [];

    for (const r of records) {
      const crop = String(r.commodity || "Unknown").trim();
      const market = String(r.market || "Unknown").trim();
      const district = String(r.district || "").trim();
      const variety = String(r.variety || "").trim();
      const grade = String(r.grade || "").trim();
      const arrivalDate = String(r.arrival_date || "").trim();
      const arrivalKey = toISODateKey(arrivalDate);
      const currentPrice = Number(r.modal_price) || 0;
      const minPrice = Number(r.min_price) || currentPrice;
      const maxPrice = Number(r.max_price) || currentPrice;

      if (currentPrice <= 0) continue;

      const lotKey = `${crop}|${market}|${variety}|${grade}`;
      if (seenLots.has(lotKey)) continue;
      seenLots.add(lotKey);

      const prevRecord = history[lotKey];
      let yesterdayPrice: number | null = null;
      let change: number | null = null;

      if (!prevRecord) {
        // First time seeing this exact lot — record today's baseline without faking a % move
        history[lotKey] = { price: currentPrice, date: arrivalKey };
      } else if (prevRecord.date === arrivalKey) {
        // Same day refresh — keep comparing against true previous day's price if we have one
        if (typeof prevRecord.prevPrice === "number" && prevRecord.prevPrice > 0) {
          yesterdayPrice = prevRecord.prevPrice;
          change = Number((((currentPrice - yesterdayPrice) / yesterdayPrice) * 100).toFixed(2));
        }
        history[lotKey] = { ...prevRecord, price: currentPrice };
      } else {
        // New arrival date! Roll yesterday forward cleanly
        yesterdayPrice = prevRecord.price;
        if (yesterdayPrice > 0) {
          change = Number((((currentPrice - yesterdayPrice) / yesterdayPrice) * 100).toFixed(2));
        }
        history[lotKey] = {
          price: currentPrice,
          date: arrivalKey,
          prevPrice: prevRecord.price,
          prevDate: prevRecord.date,
        };
      }

      formatted.push({
        crop,
        today: currentPrice,
        minPrice,
        maxPrice,
        yesterday: yesterdayPrice,
        change,
        mandi: market,
        district,
        state: String(r.state || state).trim(),
        variety,
        grade,
        arrivalDate,
        isSample: false,
      });
    }

    // Persist updated v2 history
    try {
      const nowIso = new Date().toISOString();
      await db.insert(appData).values({
        id: historyDocId,
        collection: "market_cache",
        docId: `history_v2_${cacheKey}`,
        data: JSON.stringify(history),
        createdAt: nowIso,
        updatedAt: nowIso,
      }).onConflictDoUpdate({
        target: appData.id,
        set: {
          data: JSON.stringify(history),
          updatedAt: nowIso,
        },
      });
    } catch (err) {
      console.error("Failed to save mandi price history to DB", err);
    }

    marketCache.set(cacheKey, { data: formatted, timestamp: now });
    res.json(formatted);
  } catch (error: any) {
    console.error("Mandi API Error:", error.message || error);
    res.status(500).json(createErrorResponse("Failed to fetch Mandi prices", "INTERNAL_SERVER_ERROR"));
  }
});

export default router;
