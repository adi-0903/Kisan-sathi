import { z } from "zod";
import { normalizePhoneKey } from "../utils/users";
import { MAX_UPLOAD_IMAGE_BYTES, validateBase64Image } from "../utils/fileSecurity";

export const SESSION_UID_REGEX = /^[A-Za-z0-9_:@.+-]{1,128}$/;
export const DOC_ID_REGEX = /^[A-Za-z0-9_:@.-]{1,128}$/;
export const MAX_IMAGE_BYTES = MAX_UPLOAD_IMAGE_BYTES;

export const emptyStrictObject = z.object({}).strict();

export const sessionUidSchema = z
  .string()
  .trim()
  .regex(SESSION_UID_REGEX, "Invalid session identifier format.");

export const docIdSchema = z
  .string()
  .trim()
  .regex(DOC_ID_REGEX, "Invalid document ID format.");

export const collectionSchema = z.enum([
  "users",
  "products",
  "orders",
  "subscriptions",
  "transport_requests",
  "sync_state",
]);

export const syncKeySuffixSchema = z.enum([
  "_ks_crops",
  "_ks_cattle",
  "ks_crops",
  "ks_cattle",
]);

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Please enter a valid phone number.")
  .max(20, "Phone number is too long.")
  .regex(/^[\d\s+\-()]+$/, "Phone number contains invalid characters.")
  .refine((val) => {
    const key = normalizePhoneKey(val);
    return key.length >= 10 && key.length <= 15;
  }, "Please enter a valid 10-digit mobile number.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Please enter a valid email address.")
  .max(254, "Email address is too long.")
  .email("Please enter a valid email address.");

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN must be exactly 4 digits.");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Verification code must be exactly 6 digits.");

export const languageSchema = z.enum([
  "en",
  "hi",
  "pa",
  "English",
  "Hindi",
  "Punjabi",
]);

export const roleSchema = z.enum(["consumer", "supplier"]);

export const safeImageUrlSchema = z
  .string()
  .trim()
  .max(5_600_000, "Image payload is too large.")
  .refine((val) => {
    if (val === "") return true;
    if (val.startsWith("data:")) {
      return validateBase64Image(val, MAX_IMAGE_BYTES).ok;
    }
    if (val.length > 2048) return false;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Image must be an HTTPS URL or a real JPEG, PNG, or WebP image under 4MB.");

export function estimateBase64Bytes(raw: string): number {
  const match = raw.match(/^data:image\/(jpeg|png|webp);base64,(.*)$/);
  const base64Data = match ? match[2] : raw;
  const padMatch = base64Data.match(/==?$/);
  const padLen = padMatch ? padMatch[0].length : 0;
  return (base64Data.length * 3) / 4 - padLen;
}

/**
 * Escapes PostgreSQL LIKE/ILIKE wildcard characters (%, _, \) so user input
 * is always matched literally.
 */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}
