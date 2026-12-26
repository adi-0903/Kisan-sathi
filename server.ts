import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import path from "path";
import { createServer as createViteServer } from "vite";

import healthRoutes from "./server/routes/health";
import aiRoutes from "./server/routes/ai";
import dbRoutes from "./server/routes/db";
import weatherRoutes from "./server/routes/weather";
import marketRoutes from "./server/routes/market";
import otpRoutes from "./server/routes/otp";
import locationsRoutes from "./server/routes/locations";
import authRoutes from "./server/routes/auth";
import shopRoutes from "./server/routes/shop";
import { getPool, closePool } from "./src/db/index";
import { unknownApiLimiter } from "./server/middleware/rateLimiter";
import { stopRateLimitCleanup } from "./server/middleware/pgRateLimitStore";
import { attachSession } from "./server/middleware/auth";
import { createErrorResponse, sendSafeServerError } from "./server/utils/errors";
import { generateErrorId, logInfo, logServerError } from "./server/utils/logger";

const isProdEnv = process.env.NODE_ENV === "production";
if (!isProdEnv) {
  logInfo("=== KisaniSaathi Server Startup ===");
  const envVars = [
    { key: "NEON_DATABASE_URL", isSet: Boolean(process.env.NEON_DATABASE_URL), required: true },
    { key: "GEMINI_API_KEY", isSet: Boolean(process.env.GEMINI_API_KEY), required: false },
    { key: "OPENWEATHER_API_KEY", isSet: Boolean(process.env.OPENWEATHER_API_KEY), required: false },
    { key: "DATAGOVIN_API_KEY", isSet: Boolean(process.env.DATAGOVIN_API_KEY), required: false },
    { key: "BREVO_API_KEY", isSet: Boolean(process.env.BREVO_API_KEY), required: false },
    { key: "FIREBASE_API_KEY", isSet: Boolean(process.env.FIREBASE_API_KEY), required: false },
    { key: "FIREBASE_PROJECT_ID", isSet: Boolean(process.env.FIREBASE_PROJECT_ID), required: false },
  ];
  envVars.forEach(({ key, isSet, required }) => {
    logInfo(`| ${key.padEnd(25)} | ${isSet ? "✅ SET" : required ? "❌ MISSING" : "⚠️ MISSING"} |`);
  });
  logInfo("===================================\n");
}

if (!process.env.GEMINI_API_KEY) {
  console.warn("AI service key is missing; AI endpoints will return 503 until configured.");
}

async function initDatabase() {
  const pool = getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_data (
      id TEXT PRIMARY KEY,
      collection TEXT NOT NULL,
      doc_id TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT,
      updated_at TEXT
    );
  `);

  // Performance indexes for fast lookups and listings
  await pool.query(`
    CREATE INDEX IF NOT EXISTS app_data_collection_idx ON app_data (collection);
    CREATE UNIQUE INDEX IF NOT EXISTS app_data_collection_doc_id_uidx ON app_data (collection, doc_id);
    CREATE INDEX IF NOT EXISTS products_supplier_status_idx ON products (supplier_id, status);
    CREATE INDEX IF NOT EXISTS orders_buyer_idx ON orders (buyer_id);
    CREATE INDEX IF NOT EXISTS orders_supplier_idx ON orders (supplier_id);
  `);

  // Shared multi-instance rate-limit counter table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      hits INTEGER NOT NULL DEFAULT 1,
      reset_at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rate_limits_reset_at_idx ON rate_limits (reset_at);
  `);

  // Hard PostgreSQL UNIQUE partial indexes on normalized user phone & email
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_unique_phone_idx
      ON app_data ((
        CASE
          WHEN length(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g')) = 12
            AND left(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g'), 2) = '91'
          THEN substr(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g'), 3)
          WHEN length(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g')) = 11
            AND left(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g'), 1) = '0'
          THEN substr(regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g'), 2)
          ELSE regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g')
        END
      ))
      WHERE collection = 'users'
        AND COALESCE((data::jsonb)->>'phone', '') <> '';

    CREATE UNIQUE INDEX IF NOT EXISTS users_unique_email_idx
      ON app_data ((lower(btrim((data::jsonb)->>'email'))))
      WHERE collection = 'users'
        AND COALESCE(btrim((data::jsonb)->>'email'), '') <> ''
        AND lower(btrim((data::jsonb)->>'email')) NOT LIKE '%@farm.app.local';
  `);

  logInfo("PostgreSQL schema & unique indexes verified successfully.");
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  try {
    await initDatabase();
  } catch (err: unknown) {
    logServerError(generateErrorId(), "initDatabase", err);
  }

  const isProduction = process.env.NODE_ENV === "production";

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            "'unsafe-eval'",
            "https://www.google.com",
            "https://www.gstatic.com",
            "https://apis.google.com",
          ],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:", "blob:", "https://*"],
          frameSrc: [
            "'self'",
            "https://www.google.com",
            "https://www.gstatic.com",
            "https://recaptcha.google.com",
            "https://*.firebaseapp.com",
          ],
          connectSrc: [
            "'self'",
            "https://api.anthropic.com",
            "https://generativelanguage.googleapis.com",
            "https://openweathermap.org",
            "https://api.openweathermap.org",
            "https://*.sentry.io",
            "https://www.google.com",
            "https://identitytoolkit.googleapis.com",
            "https://securetoken.googleapis.com",
            "https://firebase.googleapis.com",
            "https://*.googleapis.com",
            ...(!isProduction ? ["ws://localhost:*", "ws://127.0.0.1:*"] : []),
          ],
          frameAncestors: ["*"],
        },
      },
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      crossOriginEmbedderPolicy: false,
      xFrameOptions: false,
      crossOriginResourcePolicy: false,
    })
  );

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "5mb" }));
  app.use(attachSession);

  // Mount API routes
  app.use("/api", healthRoutes);
  app.use("/api", aiRoutes);
  app.use("/api/db", dbRoutes);
  app.use("/api/weather", weatherRoutes);
  app.use("/api/market", marketRoutes);
  app.use("/api/otp", otpRoutes);
  app.use("/api/locations", locationsRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/shop", shopRoutes);

  // Clean 404 for unknown API routes (never return index.html for broken API calls)
  app.use("/api/*", unknownApiLimiter, (_req, res) => {
    res.status(404).json(createErrorResponse("The requested resource was not found.", "NOT_FOUND"));
  });

  if (isProduction) {
    // Never expose the compiled server bundle or source maps from dist/
    app.use((req, res, next) => {
      const p = req.path.toLowerCase();
      if (p === "/server.cjs" || p.endsWith(".cjs") || p.endsWith(".map")) {
        res.status(404).json(createErrorResponse("The requested resource was not found.", "NOT_FOUND"));
        return;
      }
      next();
    });
    app.use(express.static(path.resolve("./dist"), { maxAge: "7d", dotfiles: "deny" }));
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.resolve("./dist/index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  // Global error handler (never leaks stack traces, DB errors, or paths to clients)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const e = err as { type?: string } | null;
    if (e?.type === "entity.too.large") {
      res.status(413).json(createErrorResponse("Request is too large (max 5MB).", "PAYLOAD_TOO_LARGE"));
      return;
    }
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json(createErrorResponse("Invalid request format. Please check your input.", "INVALID_JSON"));
      return;
    }
    sendSafeServerError(
      res,
      "global",
      err,
      "Something went wrong on our end. Please try again."
    );
  });

  const server = app.listen(PORT, () => {
    logInfo(`Server listening on http://localhost:${PORT}`);
    if (isProduction) {
      console.log(`Server started on port ${PORT}`);
    }
  });

  // Graceful shutdown for Render restarts & deploys
  const shutdown = (signal: string) => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);
    stopRateLimitCleanup();
    server.close(() => {
      void closePool().catch(() => undefined).finally(() => {
        process.exit(0);
      });
    });
    setTimeout(() => {
      process.exit(1);
    }, 10_000).unref();
  };
  process.on("SIGTERM", () => {
    shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    shutdown("SIGINT");
  });
}

void startServer();
