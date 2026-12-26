import crypto from "crypto";

export const MAX_VERIFY_ATTEMPTS = 5;
export const OTP_TTL_MS = 5 * 60 * 1000;

interface OtpEntry {
  code: string;
  expiresAt: number;
  attempts: number;
}

const otpMemoryStore = new Map<string, OtpEntry>();

export function cleanupExpiredOtps(): void {
  const now = Date.now();
  for (const [key, entry] of otpMemoryStore.entries()) {
    if (entry.expiresAt < now) {
      otpMemoryStore.delete(key);
    }
  }
}

export function storeOtpCode(key: string, code: string): void {
  cleanupExpiredOtps();
  otpMemoryStore.set(key, {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });
}

export function deleteOtpCode(key: string): void {
  otpMemoryStore.delete(key);
}

export type OtpCheckResult =
  | { ok: true }
  | { ok: false; status: 400 | 429; error: string };

export function verifyStoredOtpCode(key: string, submitted: string): OtpCheckResult {
  const stored = otpMemoryStore.get(key);
  if (!stored) {
    return { ok: false, status: 400, error: "No code has been requested or it expired. Please tap Resend." };
  }
  if (stored.expiresAt < Date.now()) {
    otpMemoryStore.delete(key);
    return { ok: false, status: 400, error: "Verification code expired. Please request a new one." };
  }
  stored.attempts += 1;
  if (stored.attempts > MAX_VERIFY_ATTEMPTS) {
    otpMemoryStore.delete(key);
    return { ok: false, status: 429, error: "Too many incorrect attempts. Please request a new OTP." };
  }
  const a = Buffer.from(submitted);
  const b = Buffer.from(stored.code);
  const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!isMatch) {
    return { ok: false, status: 400, error: "Incorrect verification code. Please check and try again." };
  }
  otpMemoryStore.delete(key);
  return { ok: true };
}
