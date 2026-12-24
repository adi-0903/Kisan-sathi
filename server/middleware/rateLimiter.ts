import rateLimit from "express-rate-limit";
import { createErrorResponse } from "../utils/errors";

const baseValidate = {
  trustProxy: false,
  xForwardedForHeader: false,
  forwardedHeader: false,
};

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30, // 30 req/min per IP
  standardHeaders: true,
  legacyHeaders: false,
  validate: baseValidate,
  handler: (_req, res) => {
    res.status(429).json(createErrorResponse("Too many requests. Please wait.", "TOO_MANY_REQUESTS"));
  },
});

export const dataLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120, // 120 req/min per IP (accommodates polling across screens)
  standardHeaders: true,
  legacyHeaders: false,
  validate: baseValidate,
  handler: (_req, res) => {
    res.status(429).json(createErrorResponse("Too many requests. Please wait.", "TOO_MANY_REQUESTS"));
  },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // Protects 4-digit PIN login & registration from brute-force attacks
  standardHeaders: true,
  legacyHeaders: false,
  validate: baseValidate,
  handler: (_req, res) => {
    res.status(429).json(
      createErrorResponse("Too many authentication attempts. Please try again in a few minutes.", "TOO_MANY_REQUESTS")
    );
  },
});

export const availabilityLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  validate: baseValidate,
  handler: (_req, res) => {
    res.status(429).json(
      createErrorResponse("Too many availability checks. Please wait a moment.", "TOO_MANY_REQUESTS")
    );
  },
});
