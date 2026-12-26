import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from "express-rate-limit";
import type { Request } from "express";
import { createErrorResponse } from "../utils/errors";
import { logWarn } from "../utils/logger";
import { normalizeEmailKey, normalizePhoneKey } from "../utils/users";
import { PostgresRateLimitStore } from "./pgRateLimitStore";

const MINUTE_MS = 60 * 1000;
const TEN_MINUTES_MS = 10 * MINUTE_MS;
const FIFTEEN_MINUTES_MS = 15 * MINUTE_MS;

const baseValidate = {
  trustProxy: false,
  xForwardedForHeader: false,
  forwardedHeader: false,
};

function getSessionUid(req: Request): string {
  const auth = (req as Request & { auth?: { uid?: string } }).auth;
  if (auth?.uid) return auth.uid;
  return "";
}

function maskIdentifier(raw: string): string {
  if (!raw) return "-";
  if (raw.includes("@")) {
    const [local, domain] = raw.split("@");
    const visible = local ? local.slice(0, 1) : "*";
    return `${visible}***@${domain || "***"}`;
  }
  if (raw.length > 4) {
    return `***${raw.slice(-4)}`;
  }
  return "***";
}

function logRateLimitHit(
  name: string,
  scope: "ip" | "user" | "target",
  req: Request,
  target?: string
): void {
  const ip = req.ip || "unknown";
  const uid = getSessionUid(req);
  const maskedUid = uid ? maskIdentifier(uid) : "-";
  const maskedTarget = target ? ` target=${maskIdentifier(target)}` : "";
  const safePath = `${req.baseUrl || ""}${req.path || ""}` || "/";
  logWarn(
    "rate-limit",
    `429 limiter=${name} scope=${scope} ip=${ip} user=${maskedUid}${maskedTarget} method=${req.method} path=${safePath}`
  );
}

interface LimiterConfig {
  name: string;
  windowMs: number;
  max: number;
  message: string;
}

function createIpLimiter(cfg: LimiterConfig): RateLimitRequestHandler {
  return rateLimit({
    windowMs: cfg.windowMs,
    max: cfg.max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: baseValidate,
    store: new PostgresRateLimitStore(`${cfg.name}_ip`),
    keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
    handler: (req, res) => {
      logRateLimitHit(cfg.name, "ip", req);
      res.status(429).json(createErrorResponse(cfg.message, "TOO_MANY_REQUESTS"));
    },
  });
}

function createUserLimiter(cfg: LimiterConfig): RateLimitRequestHandler {
  return rateLimit({
    windowMs: cfg.windowMs,
    max: cfg.max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: baseValidate,
    store: new PostgresRateLimitStore(`${cfg.name}_user`),
    skip: (req) => !getSessionUid(req),
    keyGenerator: (req) => `u:${getSessionUid(req)}`,
    handler: (req, res) => {
      logRateLimitHit(cfg.name, "user", req);
      res.status(429).json(createErrorResponse(cfg.message, "TOO_MANY_REQUESTS"));
    },
  });
}

function getPhoneTarget(req: Request): string {
  const body = (req.body ?? {}) as { phone?: unknown };
  return typeof body.phone === "string" ? normalizePhoneKey(body.phone) : "";
}

function getEmailOrPhoneTarget(req: Request): string {
  const body = (req.body ?? {}) as { email?: unknown; phone?: unknown };
  const email = typeof body.email === "string" ? normalizeEmailKey(body.email) : "";
  if (email) return `email:${email}`;
  const phone = typeof body.phone === "string" ? normalizePhoneKey(body.phone) : "";
  if (phone) return `phone:${phone}`;
  return "";
}

function createTargetLimiter(
  cfg: LimiterConfig,
  getTarget: (req: Request) => string
): RateLimitRequestHandler {
  return rateLimit({
    windowMs: cfg.windowMs,
    max: cfg.max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: baseValidate,
    store: new PostgresRateLimitStore(`${cfg.name}_target`),
    skip: (req) => !getTarget(req),
    keyGenerator: (req) => `t:${getTarget(req)}`,
    handler: (req, res) => {
      logRateLimitHit(cfg.name, "target", req, getTarget(req));
      res.status(429).json(createErrorResponse(cfg.message, "TOO_MANY_REQUESTS"));
    },
  });
}

// --- A. Sensitive Endpoints ---

export const loginLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "login",
    windowMs: FIFTEEN_MINUTES_MS,
    max: 10,
    message: "Too many login attempts from this network. Please wait 15 minutes and try again.",
  }),
  createTargetLimiter(
    {
      name: "login_1m",
      windowMs: MINUTE_MS,
      max: 5,
      message: "Too many login attempts for this account. Please wait a minute and try again.",
    },
    getPhoneTarget
  ),
  createTargetLimiter(
    {
      name: "login_15m",
      windowMs: FIFTEEN_MINUTES_MS,
      max: 10,
      message: "Too many login attempts for this account. Please wait 15 minutes and try again.",
    },
    getPhoneTarget
  ),
];

export const registerLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "register",
    windowMs: FIFTEEN_MINUTES_MS,
    max: 5,
    message: "Too many signup attempts from this network. Please wait 15 minutes and try again.",
  }),
  createTargetLimiter(
    {
      name: "register",
      windowMs: FIFTEEN_MINUTES_MS,
      max: 3,
      message: "Too many signup attempts for this phone or email. Please try again later.",
    },
    getEmailOrPhoneTarget
  ),
];

export const availabilityLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "availability",
    windowMs: MINUTE_MS,
    max: 15,
    message: "Too many availability checks. Please wait a minute and try again.",
  }),
];

export const otpSendLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "otp_send",
    windowMs: TEN_MINUTES_MS,
    max: 5,
    message: "Too many OTP requests. Please wait a few minutes and try again.",
  }),
  createTargetLimiter(
    {
      name: "otp_send",
      windowMs: TEN_MINUTES_MS,
      max: 3,
      message: "Too many verification codes requested for this email or phone. Please wait 10 minutes.",
    },
    getEmailOrPhoneTarget
  ),
];

export const otpVerifyLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "otp_verify",
    windowMs: TEN_MINUTES_MS,
    max: 10,
    message: "Too many verification attempts. Please wait a few minutes and try again.",
  }),
  createTargetLimiter(
    {
      name: "otp_verify",
      windowMs: TEN_MINUTES_MS,
      max: 5,
      message: "Too many verification attempts for this email or phone. Please wait 10 minutes.",
    },
    getEmailOrPhoneTarget
  ),
];

export const aiChatLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "ai_chat",
    windowMs: MINUTE_MS,
    max: 20,
    message: "Too many AI chat requests. Please wait a moment and try again.",
  }),
  createUserLimiter({
    name: "ai_chat",
    windowMs: MINUTE_MS,
    max: 15,
    message: "You have sent too many AI chat messages. Please wait a moment.",
  }),
];

export const aiVisionLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "ai_vision",
    windowMs: MINUTE_MS,
    max: 10,
    message: "Too many image scan requests. Please wait a minute and try again.",
  }),
  createUserLimiter({
    name: "ai_vision",
    windowMs: MINUTE_MS,
    max: 6,
    message: "You have scanned too many images. Please wait a minute and try again.",
  }),
];

export const sprayRecLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "spray_rec",
    windowMs: MINUTE_MS,
    max: 15,
    message: "Too many spray advisory requests. Please wait a minute and try again.",
  }),
  createUserLimiter({
    name: "spray_rec",
    windowMs: MINUTE_MS,
    max: 10,
    message: "You have requested too many spray advisories. Please wait a minute.",
  }),
];

export const checkoutLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "checkout",
    windowMs: MINUTE_MS,
    max: 15,
    message: "Too many checkout attempts. Please wait a minute and try again.",
  }),
  createUserLimiter({
    name: "checkout",
    windowMs: MINUTE_MS,
    max: 10,
    message: "Too many orders placed in a short time. Please wait a minute.",
  }),
];

// --- B. Database Writes ---

export const dbWriteLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "db_write",
    windowMs: MINUTE_MS,
    max: 60,
    message: "Too many save requests. Please slow down and try again shortly.",
  }),
  createUserLimiter({
    name: "db_write",
    windowMs: MINUTE_MS,
    max: 40,
    message: "Too many save requests for this account. Please wait a moment.",
  }),
];

export const dbDeleteLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "db_delete",
    windowMs: MINUTE_MS,
    max: 30,
    message: "Too many delete requests. Please wait a moment and try again.",
  }),
  createUserLimiter({
    name: "db_delete",
    windowMs: MINUTE_MS,
    max: 20,
    message: "Too many delete requests for this account. Please wait a moment.",
  }),
];

// --- C. Normal Reads & External Proxies ---

export const dbReadLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "db_read",
    windowMs: MINUTE_MS,
    max: 180,
    message: "Too many requests. Please wait a moment and try again.",
  }),
  createUserLimiter({
    name: "db_read",
    windowMs: MINUTE_MS,
    max: 120,
    message: "Too many requests for this account. Please wait a moment.",
  }),
];

export const dbAggregateLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "db_aggregate",
    windowMs: MINUTE_MS,
    max: 60,
    message: "Too many requests. Please wait a moment and try again.",
  }),
  createUserLimiter({
    name: "db_aggregate",
    windowMs: MINUTE_MS,
    max: 40,
    message: "Too many requests for this account. Please wait a moment.",
  }),
];

export const externalReadLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "external_read",
    windowMs: MINUTE_MS,
    max: 60,
    message: "Too many data requests. Please wait a moment and try again.",
  }),
  createUserLimiter({
    name: "external_read",
    windowMs: MINUTE_MS,
    max: 40,
    message: "Too many data requests for this account. Please wait a moment.",
  }),
];

export const locationStaticLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "loc_static",
    windowMs: MINUTE_MS,
    max: 180,
    message: "Too many requests. Please wait a moment and try again.",
  }),
];

export const locationLookupLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "loc_lookup",
    windowMs: MINUTE_MS,
    max: 60,
    message: "Too many location requests. Please wait a moment and try again.",
  }),
];

export const pincodeLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "pincode_lookup",
    windowMs: MINUTE_MS,
    max: 30,
    message: "Too many pincode lookups. Please wait a moment and try again.",
  }),
];

// --- D. Public Config, Health & Unknown API Fallback ---

export const publicConfigLimiters: RateLimitRequestHandler[] = [
  createIpLimiter({
    name: "public_config",
    windowMs: MINUTE_MS,
    max: 60,
    message: "Too many requests. Please wait a moment and try again.",
  }),
];

export const unknownApiLimiter: RateLimitRequestHandler = createIpLimiter({
  name: "unknown_api",
  windowMs: MINUTE_MS,
  max: 60,
  message: "Too many requests. Please wait a moment and try again.",
});

// Backwards-compatible aliases if anything imports the legacy names
export const aiLimiter = aiChatLimiters[0];
export const dataLimiter = dbReadLimiters[0];
export const authLimiter = loginLimiters[0];
export const availabilityLimiter = availabilityLimiters[0];
