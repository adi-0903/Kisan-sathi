import { Router } from "express";
import { externalReadLimiters, sprayRecLimiters } from "../middleware/rateLimiter";
import { requireVerifiedSession } from "../middleware/auth";
import { validateBody, validateQuery } from "../middleware/validate";
import { sprayRecBodySchema, weatherQuerySchema } from "../validation/schemas";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { logWarn } from "../utils/logger";
import { isGeminiEnabled, initGemini } from "../services/ai";
import { asyncHandler, safeExternalFetch } from "../utils/security";

const router = Router();

interface WeatherItem {
  dt: number;
  main: {
    temp: number;
    temp_min: number;
    temp_max: number;
    feels_like?: number;
    humidity?: number;
    pressure?: number;
  };
  weather: Array<{ main: string; description: string; icon: string }>;
  wind?: { speed?: number };
  pop?: number;
}

interface CurrentWeatherPayload {
  dt?: number;
  name?: string;
  sys?: { country?: string };
  main?: { temp?: number; feels_like?: number; humidity?: number; pressure?: number };
  visibility?: number;
  wind?: { speed?: number };
  weather?: Array<{ main?: string; description?: string; icon?: string }>;
}

interface DailyForecastItem {
  day: string;
  date: string;
  temp: number;
  tempMin: number;
  tempMax: number;
  main: string;
  condition: string;
  description: string;
  windSpeed: number;
  rainProb: number;
  icon: string;
}

interface CoordsResult {
  lat: string;
  lon: string;
  label?: string;
}

async function resolveCoords(
  apiKey: string,
  latRaw?: unknown,
  lonRaw?: unknown,
  cityRaw?: unknown,
  stateRaw?: unknown
): Promise<CoordsResult> {
  const latNum = Number(latRaw);
  const lonNum = Number(lonRaw);
  if (
    latRaw !== undefined &&
    lonRaw !== undefined &&
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum) &&
    Math.abs(latNum) <= 90 &&
    Math.abs(lonNum) <= 180
  ) {
    return { lat: String(latNum), lon: String(lonNum) };
  }

  const city = typeof cityRaw === "string" ? cityRaw.trim() : "";
  const state = typeof stateRaw === "string" ? stateRaw.trim() : "";
  if (city) {
    const query = [city, state, "IN"].filter(Boolean).join(",");
    const geoUrl = new URL("https://api.openweathermap.org/geo/1.0/direct");
    geoUrl.searchParams.set("q", query);
    geoUrl.searchParams.set("limit", "1");
    geoUrl.searchParams.set("appid", apiKey);
    const geoRes = await safeExternalFetch(geoUrl.toString());
    if (geoRes.ok) {
      const geoData = (await geoRes.json()) as Array<{ lat?: number; lon?: number; name?: string; state?: string }>;
      if (Array.isArray(geoData) && geoData[0]?.lat !== undefined && geoData[0]?.lon !== undefined) {
        return {
          lat: String(geoData[0].lat),
          lon: String(geoData[0].lon),
          label: [geoData[0].name, geoData[0].state].filter(Boolean).join(", "),
        };
      }
    }
  }

  // Fallback default coordinates only when no GPS or profile city was provided
  return { lat: "30.9010", lon: "75.8573", label: "Ludhiana, Punjab" };
}

router.get("/", ...externalReadLimiters, validateQuery(weatherQuerySchema), asyncHandler(async (req, res) => {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) {
      res.status(503).json(
        createErrorResponse(
          "Live weather service is temporarily unavailable. Please try again later.",
          "SERVICE_UNAVAILABLE"
        )
      );
      return;
    }

    const { lat, lon, label } = await resolveCoords(
      apiKey,
      req.query.lat,
      req.query.lon,
      req.query.city,
      req.query.state
    );

    const currentUrl = new URL("https://api.openweathermap.org/data/2.5/weather");
    currentUrl.searchParams.set("lat", lat);
    currentUrl.searchParams.set("lon", lon);
    currentUrl.searchParams.set("units", "metric");
    currentUrl.searchParams.set("appid", apiKey);

    const forecastUrl = new URL("https://api.openweathermap.org/data/2.5/forecast");
    forecastUrl.searchParams.set("lat", lat);
    forecastUrl.searchParams.set("lon", lon);
    forecastUrl.searchParams.set("units", "metric");
    forecastUrl.searchParams.set("appid", apiKey);

    const [currentRes, forecastRes] = await Promise.all([
      safeExternalFetch(currentUrl.toString()),
      safeExternalFetch(forecastUrl.toString()),
    ]);

    if (!currentRes.ok || !forecastRes.ok) {
      const failed = !currentRes.ok ? currentRes : forecastRes;
      logWarn("weather.upstream", `OpenWeather returned HTTP ${failed.status}`);
      res.status(502).json(createErrorResponse("Weather data is temporarily unavailable. Please try again.", "BAD_GATEWAY"));
      return;
    }

    const currentData = (await currentRes.json()) as CurrentWeatherPayload;
    const forecastData = (await forecastRes.json()) as { list?: WeatherItem[] };

    const toIST = (dateObj: Date) => new Date(dateObj.getTime() + 5.5 * 60 * 60 * 1000);

    const dailyData: DailyForecastItem[] = [];
    const seenDays = new Set<string>();

    for (const item of forecastData.list || []) {
      const istDate = toIST(new Date(item.dt * 1000));
      const dayStr = istDate.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      const dateStr = istDate.toLocaleDateString("en-US", { timeZone: "UTC" });

      if (!seenDays.has(dateStr)) {
        seenDays.add(dateStr);
        dailyData.push({
          day: dayStr,
          date: dateStr,
          temp: Math.round(item.main.temp),
          tempMin: Math.round(item.main.temp_min),
          tempMax: Math.round(item.main.temp_max),
          main: item.weather[0].main,
          condition: item.weather[0].main,
          description: item.weather[0].description,
          windSpeed: Math.round((item.wind?.speed || 0) * 3.6),
          rainProb: Math.round((item.pop || 0) * 100),
          icon: item.weather[0].icon,
        });
      }
    }

    const hourly = (forecastData.list || []).slice(0, 8).map((item) => {
      const istDate = toIST(new Date(item.dt * 1000));
      const hour = istDate.getUTCHours();
      const ampm = hour >= 12 ? "PM" : "AM";
      const hr12 = hour % 12 || 12;
      return {
        time: `${hr12} ${ampm}`,
        temp: Math.round(item.main.temp),
        rainProb: Math.round((item.pop || 0) * 100),
        windSpeed: Math.round((item.wind?.speed || 0) * 3.6),
        condition: item.weather[0].main,
        icon: item.weather[0].icon,
      };
    });

    const currentTemp = Math.round(currentData.main?.temp ?? 0);
    const feelsLike = Math.round(currentData.main?.feels_like ?? currentTemp);
    const currentWind = Math.round((currentData.wind?.speed ?? 0) * 3.6);
    const currentRainProb = Math.round((forecastData.list?.[0]?.pop ?? 0) * 100);
    const isSprayWindow = currentWind < 15 && currentRainProb < 30 && currentTemp >= 15 && currentTemp <= 35;

    const liveCity = currentData.name || label || "Your Location";
    const country = currentData.sys?.country || "IN";

    res.json({
      temp: currentTemp,
      feelsLike,
      humidity: currentData.main?.humidity ?? 0,
      pressure: currentData.main?.pressure ?? 0,
      visibility: currentData.visibility ? Math.round(currentData.visibility / 1000) : null,
      windSpeed: currentWind,
      rainProb: currentRainProb,
      sprayWindow: isSprayWindow,
      condition: currentData.weather?.[0]?.main || "Clear",
      description: currentData.weather?.[0]?.description || "",
      icon: currentData.weather?.[0]?.icon || null,
      city: liveCity,
      country,
      updatedAt: new Date((currentData.dt || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
      isLive: true,
      hourly,
      forecast: dailyData,
    });
  } catch (error: unknown) {
    sendSafeServerError(res, "weather.get", error, "Unable to load weather right now. Please try again.");
  }
}));

const sprayRecCache = new Map<string, { payload: Record<string, unknown>; timestamp: number }>();
const SPRAY_CACHE_TTL_MS = 15 * 60 * 1000;
const SPRAY_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];

router.post("/spray-recommendation", requireVerifiedSession, ...sprayRecLimiters, validateBody(sprayRecBodySchema), asyncHandler(async (req, res) => {
  try {
    const { forecastData } = req.body;
    const firstDay = Array.isArray(forecastData) && forecastData.length > 0 ? forecastData[0] : null;
    const cacheKey = firstDay
      ? `${firstDay.date || firstDay.day || ""}|${firstDay.temp}|${firstDay.windSpeed}|${firstDay.rainProb}|${firstDay.condition}`
      : "empty";

    const cached = sprayRecCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < SPRAY_CACHE_TTL_MS) {
      return res.json(cached.payload);
    }

    const systemPrompt = `You are an expert AI agronomist analyzing live weather data.
Given the following weather forecast, determine if the next few days are suitable for spraying pesticide.
Consider:
- High wind speed (>15 km/h) causes spray drift.
- High rain probability (>30%) washes away chemicals.
- Extreme temperatures (<15°C or >35°C) are generally poor.
Respond in JSON format: { "recommendation": "Spray Now / Wait", "reasoning": "Simple, short reasoning.", "isGood": true }.`;

    if (isGeminiEnabled() && firstDay) {
      const ai = initGemini();
      for (const model of SPRAY_MODELS) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [systemPrompt, "Forecast: " + JSON.stringify(forecastData)],
            config: { responseMimeType: "application/json" },
          });
          const parsed = JSON.parse(response.text || "{}");
          if (typeof parsed?.isGood === "boolean" && parsed?.recommendation) {
            sprayRecCache.set(cacheKey, { payload: parsed, timestamp: Date.now() });
            return res.json(parsed);
          }
        } catch (geminiError: unknown) {
          const errObj = geminiError as { status?: unknown; code?: unknown } | null;
          const status = errObj?.status ?? errObj?.code ?? "ERR";
          logWarn("weather.sprayRec", `${model} unavailable (${String(status)}), trying fallback.`);
        }
      }
    }

    // Rule-based advisory derived strictly from the live OpenWeather forecast passed in
    let isGood = true;
    let reasoning = "Conditions from the live forecast look acceptable for spraying.";

    if (firstDay) {
      if (firstDay.windSpeed > 15 && firstDay.rainProb > 30) {
        isGood = false;
        reasoning = "High winds and rain risk in the live forecast make spraying unsafe.";
      } else if (firstDay.windSpeed > 15) {
        isGood = false;
        reasoning = `Wind speed (${firstDay.windSpeed} km/h) may cause spray drift.`;
      } else if (firstDay.rainProb > 30) {
        isGood = false;
        reasoning = `Rain probability (${firstDay.rainProb}%) could wash away spray.`;
      } else if (firstDay.temp < 15 || firstDay.temp > 35) {
        isGood = false;
        reasoning = `Temperature (${firstDay.temp}°C) is outside the optimal 15–35°C spray range.`;
      }
    }

    const rulePayload = {
      recommendation: isGood ? "Spray Now" : "Wait",
      reasoning,
      isGood,
    };
    sprayRecCache.set(cacheKey, { payload: rulePayload, timestamp: Date.now() });
    res.json(rulePayload);
  } catch (error: unknown) {
    sendSafeServerError(res, "weather.sprayRec", error, "Unable to generate a spray advisory right now. Please try again.");
  }
}));

export default router;
