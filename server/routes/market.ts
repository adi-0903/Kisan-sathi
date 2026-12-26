import { Router } from "express";
import { externalReadLimiters } from "../middleware/rateLimiter";
import { validateQuery } from "../middleware/validate";
import { marketQuerySchema } from "../validation/schemas";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { generateErrorId, logServerError } from "../utils/logger";
import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData } from "../../src/db/schema.js";
import { classifyCommodity, type MarketCategory, type MarketUnit } from "../../src/lib/marketCategory.js";
import { asyncHandler, safeExternalFetch } from "../utils/security";

export type { MarketCategory, MarketUnit };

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

const ALL_INDIA_STAPLES = [
  "Wheat",
  "Paddy(Common)",
  "Maize",
  "Mustard",
  "Cotton",
  "Potato",
  "Onion",
  "Tomato",
  "Apple",
  "Banana",
  "Pomegranate",
];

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

const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";

async function fetchAgmarknetRecords(
  apiKey: string,
  state: string,
  commodityFilter?: string
): Promise<Array<Record<string, unknown>>> {
  const baseUrl = `https://api.data.gov.in/resource/${RESOURCE_ID}`;

  if (state.toLowerCase() === "all india") {
    const targets = commodityFilter ? [commodityFilter] : ALL_INDIA_STAPLES;
    const perLimit = commodityFilter ? "100" : "15";
    const results = await Promise.allSettled(
      targets.map(async (commodity) => {
        const params = new URLSearchParams({
          "api-key": apiKey,
          format: "json",
          limit: perLimit,
          "filters[commodity]": commodity,
        });
        const targetUrl = new URL(baseUrl);
        targetUrl.search = params.toString();
        const resp = await safeExternalFetch(targetUrl.toString());
        if (!resp.ok) return [];
        const data = (await resp.json()) as { records?: Array<Record<string, unknown>> };
        return Array.isArray(data.records) ? data.records : [];
      })
    );
    return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  }

  const params = new URLSearchParams({
    "api-key": apiKey,
    format: "json",
    limit: "1000",
    "filters[state.keyword]": state,
  });
  if (commodityFilter) {
    params.set("filters[commodity]", commodityFilter);
  }

  const firstUrl = new URL(baseUrl);
  firstUrl.search = params.toString();
  const firstResp = await safeExternalFetch(firstUrl.toString());
  if (!firstResp.ok) {
    throw Object.assign(new Error(`Market API Error: ${firstResp.statusText}`), {
      status: firstResp.status,
    });
  }

  const firstData = (await firstResp.json()) as {
    total?: number;
    records?: Array<Record<string, unknown>>;
  };
  let records = Array.isArray(firstData.records) ? firstData.records : [];
  const total = Number(firstData.total) || records.length;

  // Fetch one additional page if state exceeds 1,000 lots so crops aren't truncated
  if (!commodityFilter && total > records.length && records.length === 1000) {
    params.set("offset", "1000");
    try {
      const nextUrl = new URL(baseUrl);
      nextUrl.search = params.toString();
      const nextResp = await safeExternalFetch(nextUrl.toString());
      if (nextResp.ok) {
        const nextData = (await nextResp.json()) as { records?: Array<Record<string, unknown>> };
        if (Array.isArray(nextData.records)) {
          records = records.concat(nextData.records);
        }
      }
    } catch {
      // Keep first 1,000 real records if page 2 times out
    }
  }

  return records;
}

router.get("/", ...externalReadLimiters, validateQuery(marketQuerySchema), asyncHandler(async (req, res) => {
  try {
    const state = normalizeState(req.query.state);
    const rawCommodity = typeof req.query.commodity === "string" ? req.query.commodity.trim() : "";
    const commodityFilter = rawCommodity && rawCommodity.length <= 60 ? rawCommodity : undefined;
    const apiKey = process.env.DATAGOVIN_API_KEY;
    if (!apiKey) {
      res.status(503).json(
        createErrorResponse(
          "Live market rates are temporarily unavailable. Please try again later.",
          "SERVICE_UNAVAILABLE"
        )
      );
      return;
    }

    const isAllIndia = state.toLowerCase() === "all india";
    const cacheKey = `${state.toLowerCase()}:${(commodityFilter || "").toLowerCase()}`;
    const now = Date.now();
    const cached = marketCache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS && req.query.refresh !== "true") {
      return res.json(cached.data);
    }

    let records: Array<Record<string, unknown>>;
    try {
      records = await fetchAgmarknetRecords(apiKey, state, commodityFilter);
    } catch (fetchErr: unknown) {
      sendSafeServerError(
        res,
        "market.upstream",
        fetchErr,
        "Live market rates are temporarily unavailable. Please try again.",
        502
      );
      return;
    }

    // Load date-aware price history from DB (v2 key prevents legacy bad baselines like Cauliflower -72%)
    const stateKey = state.toLowerCase().replace(/\s+/g, "_");
    const historyDocId = `market_cache:history_v2_${stateKey}`;
    const historyMap = new Map<string, StoredPriceRecord>();
    try {
      const [row] = await db.select().from(appData).where(eq(appData.id, historyDocId));
      if (row) {
        const parsed = JSON.parse(row.data) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed as Record<string, StoredPriceRecord>)) {
            if (k !== "__proto__" && k !== "constructor" && k !== "prototype") {
              historyMap.set(k, v);
            }
          }
        }
      }
    } catch (err) {
      logServerError(generateErrorId(), "market.loadHistory", err);
    }

    const seenLots = new Set<string>();
    const formatted: Array<Record<string, unknown>> = [];

    for (const r of records) {
      const crop = String(r.commodity || "Unknown").trim();
      const market = String(r.market || "Unknown").trim();
      const recordState = String(r.state || state).trim();
      const district = String(r.district || "").trim();
      const variety = String(r.variety || "").trim();
      const grade = String(r.grade || "").trim();
      const arrivalDate = String(r.arrival_date || "").trim();
      const arrivalKey = toISODateKey(arrivalDate);
      const currentPrice = Number(r.modal_price) || 0;
      const minPrice = Number(r.min_price) || currentPrice;
      const maxPrice = Number(r.max_price) || currentPrice;

      if (currentPrice <= 0) continue;

      const lotKey = isAllIndia
        ? `${recordState}|${crop}|${market}|${variety}|${grade}`
        : `${crop}|${market}|${variety}|${grade}`;
      if (seenLots.has(lotKey)) continue;
      seenLots.add(lotKey);

      const prevRecord = historyMap.get(lotKey);
      let yesterdayPrice: number | null = null;
      let change: number | null = null;

      if (!prevRecord) {
        historyMap.set(lotKey, { price: currentPrice, date: arrivalKey });
      } else if (prevRecord.date === arrivalKey) {
        if (typeof prevRecord.prevPrice === "number" && prevRecord.prevPrice > 0) {
          yesterdayPrice = prevRecord.prevPrice;
          change = Number((((currentPrice - yesterdayPrice) / yesterdayPrice) * 100).toFixed(2));
        }
        historyMap.set(lotKey, { ...prevRecord, price: currentPrice });
      } else {
        yesterdayPrice = prevRecord.price;
        if (yesterdayPrice > 0) {
          change = Number((((currentPrice - yesterdayPrice) / yesterdayPrice) * 100).toFixed(2));
        }
        historyMap.set(lotKey, {
          price: currentPrice,
          date: arrivalKey,
          prevPrice: prevRecord.price,
          prevDate: prevRecord.date,
        });
      }

      const { category, unit } = classifyCommodity(crop);
      const divisor = unit === "kg" ? 100 : 1;
      const toUnit = (val: number) =>
        unit === "kg" ? Number((val / divisor).toFixed(2)) : Math.round(val);

      formatted.push({
        crop,
        category,
        unit,
        today: currentPrice,
        minPrice,
        maxPrice,
        yesterday: yesterdayPrice,
        pricePerUnit: toUnit(currentPrice),
        minPricePerUnit: toUnit(minPrice),
        maxPricePerUnit: toUnit(maxPrice),
        change,
        mandi: market,
        district,
        state: recordState,
        variety,
        grade,
        arrivalDate,
      });
    }

    // Persist updated v2 history
    try {
      const serializedHistory = JSON.stringify(Object.fromEntries(historyMap.entries()));
      const nowIso = new Date().toISOString();
      await db.insert(appData).values({
        id: historyDocId,
        collection: "market_cache",
        docId: `history_v2_${stateKey}`,
        data: serializedHistory,
        createdAt: nowIso,
        updatedAt: nowIso,
      }).onConflictDoUpdate({
        target: appData.id,
        set: {
          data: serializedHistory,
          updatedAt: nowIso,
        },
      });
    } catch (err) {
      logServerError(generateErrorId(), "market.saveHistory", err);
    }

    marketCache.set(cacheKey, { data: formatted, timestamp: now });
    res.json(formatted);
  } catch (error: unknown) {
    sendSafeServerError(res, "market.get", error, "Unable to fetch market rates right now. Please try again.");
  }
}));

export default router;
