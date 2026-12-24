import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { isGeminiEnabled } from "../services/ai";
import { createErrorResponse } from "../utils/errors";

const router = Router();

let lastDbCheck = { ok: false, latencyMs: 0, checkedAt: 0 };
const DB_CHECK_TTL_MS = 10_000;

async function checkDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
  const now = Date.now();
  if (lastDbCheck.checkedAt > 0 && now - lastDbCheck.checkedAt < DB_CHECK_TTL_MS) {
    return { ok: lastDbCheck.ok, latencyMs: lastDbCheck.latencyMs };
  }
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    lastDbCheck = { ok: true, latencyMs: Date.now() - start, checkedAt: now };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Health DB check error:", msg);
    lastDbCheck = { ok: false, latencyMs: Date.now() - start, checkedAt: now };
  }
  return { ok: lastDbCheck.ok, latencyMs: lastDbCheck.latencyMs };
}

router.get("/health", (_req, res) => {
  void (async () => {
    try {
      const dbStatus = await checkDatabase();
      res.status(dbStatus.ok ? 200 : 503).json({
        status: dbStatus.ok ? "ok" : "degraded",
        database: dbStatus.ok ? "connected" : "unreachable",
        dbLatencyMs: dbStatus.latencyMs,
        gemini: isGeminiEnabled(),
        weather: !!process.env.OPENWEATHER_API_KEY,
        market: !!process.env.DATAGOVIN_API_KEY,
        emailOtp: !!(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL),
        firebasePhoneAuth: !!(
          process.env.FIREBASE_API_KEY &&
          process.env.FIREBASE_AUTH_DOMAIN &&
          process.env.FIREBASE_PROJECT_ID &&
          process.env.FIREBASE_APP_ID
        ),
        uptime: Math.floor(process.uptime()),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("Health API Error:", msg);
      res.status(500).json(createErrorResponse("Health check failed.", "INTERNAL_SERVER_ERROR"));
    }
  })();
});

export default router;
