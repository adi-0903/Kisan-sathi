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
import { createPool, db } from "./src/db/index";
import { neonTestTable } from "./src/db/schema";

console.log("=== KisaniSaathi Server Startup ===");
const envVars = [
  { key: "GEMINI_API_KEY", required: false },
  { key: "OPENWEATHER_API_KEY", required: false },
  { key: "DATAGOVIN_API_KEY", required: false },
  { key: "BREVO_API_KEY", required: false },
  { key: "PHONE_EMAIL_CLIENT_ID", required: false },
  { key: "FAST2SMS_API_KEY", required: false },
];

envVars.forEach(({ key, required }) => {
  const isSet = !!process.env[key];
  console.log(`| ${key.padEnd(25)} | ${isSet ? "✅ SET" : (required ? "❌ MISSING" : "⚠️ MISSING")} |`);
});

const isGeminiSet = !!process.env.GEMINI_API_KEY;
if (!isGeminiSet) {
  console.error("\nCRITICAL: GEMINI_API_KEY must be set for full AI functionality.");
}
console.log("===================================\n");

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Initialize and verify Neon DB table exists
  try {
    const pool = createPool();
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
    console.log("PostgreSQL app_data table verified/created successfully.");
    await pool.end();
  } catch (err) {
    console.error("Database initialization failed:", err);
  }

  const isProduction = process.env.NODE_ENV === "production";

  app.set("trust proxy", 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://www.phone.email", "https://auth.phone.email"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", "https://*"],
        frameSrc: ["'self'", "https://www.phone.email", "https://auth.phone.email", "https://user.phone.email"],
        connectSrc: [
          "'self'",
          "https://api.anthropic.com",
          "https://generativelanguage.googleapis.com",
          "https://openweathermap.org",
          "https://api.openweathermap.org",
          "https://*.sentry.io",
          "https://www.phone.email",
          "https://auth.phone.email",
          "https://user.phone.email",
          ...(!isProduction ? ["ws://localhost:*", "ws://127.0.0.1:*"] : []),
        ],
        frameAncestors: ["*"],
      },
    },
    crossOriginEmbedderPolicy: false,
    xFrameOptions: false,
    crossOriginResourcePolicy: false,
  }));

  app.use(cors());
  app.use(express.json({ limit: "50mb" }));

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

  // Neon DB Test Route
  app.get("/api/test-neon", async (req, res) => {
    try {
      await db.insert(neonTestTable).values({
        message: `Test message ${new Date().toISOString()}`
      });
      const users = await db.select().from(neonTestTable);
      res.json({ success: true, count: users.length, users });
    } catch (error: any) {
      console.error("Neon test error:", error);
      res.status(500).json({ error: error.message || "Failed to query Neon Postgres DB" });
    }
  });

  if (isProduction) {
    app.use(express.static(path.resolve("./dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve("./dist/index.html"));
    });
  } else {
    // We only use Vite for non-production environments to avoid building
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
