import crypto from "crypto";
import type { Request, Response, NextFunction, RequestHandler } from "express";

const ALLOWED_EXTERNAL_HOSTS = new Set<string>([
  "api.openweathermap.org",
  "api.data.gov.in",
  "api.postalpincode.in",
  "nominatim.openstreetmap.org",
  "identitytoolkit.googleapis.com",
  "api.brevo.com",
]);

/**
 * Escapes HTML special characters to prevent HTML injection / XSS in templates.
 */
export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates a cryptographically secure random identifier.
 */
export function createSecureId(prefix = ""): string {
  const token = crypto.randomBytes(6).toString("hex");
  return prefix ? `${prefix}_${Date.now().toString(36)}_${token}` : `${Date.now().toString(36)}_${token}`;
}

/**
 * Validates that an outbound URL uses HTTPS and targets an explicitly allowlisted host.
 */
export function validateExternalUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error(`Disallowed URL protocol: ${parsed.protocol}`);
  }
  if (!ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname)) {
    throw new Error(`Disallowed external host: ${parsed.hostname}`);
  }
  return parsed;
}

/**
 * Performs a fetch only after validating the target URL against the HTTPS host allowlist.
 */
export async function safeExternalFetch(rawUrl: string, init?: RequestInit): Promise<globalThis.Response> {
  const validated = validateExternalUrl(rawUrl);
  return fetch(validated.toString(), init);
}

/**
 * Wraps an async Express route handler so rejected promises are passed to Express error middleware
 * and satisfies @typescript-eslint/no-misused-promises.
 */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}

/**
 * Safely reads a string property from a plain record without dynamic prototype traversal.
 */
export function safeGet<T>(map: Map<string, T>, key: string): T | undefined {
  return map.get(key);
}
