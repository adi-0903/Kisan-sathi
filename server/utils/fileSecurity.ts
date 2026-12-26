import crypto from "crypto";

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export const MAX_UPLOAD_IMAGE_BYTES = 4 * 1024 * 1024;

const EXT_BY_MIME = new Map<AllowedImageMime, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

export interface VerifiedImageResult {
  ok: true;
  mimeType: AllowedImageMime;
  ext: string;
  base64Data: string;
  byteLength: number;
  error?: undefined;
}

export interface RejectedImageResult {
  ok: false;
  error: string;
  mimeType?: undefined;
  ext?: undefined;
  base64Data?: undefined;
  byteLength?: undefined;
}

/**
 * Inspects the real magic bytes of a decoded buffer (never trusts browser MIME headers).
 */
export function detectImageMimeFromBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Validates a base64 image payload (with or without data URL prefix) by checking:
 * 1) allowed MIME prefix if present
 * 2) strict decoded byte size <= 4 MB
 * 3) real file magic bytes (rejects renamed .exe, SVG, HTML, PDF, etc.)
 * 4) declared MIME matches actual file bytes
 */
export function validateBase64Image(
  raw: string,
  maxBytes: number = MAX_UPLOAD_IMAGE_BYTES
): VerifiedImageResult | RejectedImageResult {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, error: "Image payload is missing or invalid." };
  }

  let declaredMime: AllowedImageMime | null = null;
  let base64Data = raw.trim();

  const dataUrlMatch = base64Data.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (dataUrlMatch) {
    declaredMime = `image/${dataUrlMatch[1]}` as AllowedImageMime;
    base64Data = dataUrlMatch[2];
  } else if (base64Data.includes("data:") || base64Data.includes(":")) {
    return { ok: false, error: "Invalid image. Only JPEG, PNG, or WebP files under 4MB are accepted." };
  } else {
    base64Data = base64Data.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
      return { ok: false, error: "Invalid image encoding. Please upload a valid JPEG, PNG, or WebP image." };
    }
  }

  // Fast upper-bound byte estimate before allocating buffer
  const padMatch = base64Data.match(/==?$/);
  const padLen = padMatch ? padMatch[0].length : 0;
  const estimatedBytes = Math.floor((base64Data.length * 3) / 4) - padLen;
  if (estimatedBytes < 12 || estimatedBytes > maxBytes) {
    return { ok: false, error: "Image must be a valid JPEG, PNG, or WebP file under 4MB." };
  }

  const decoded = Buffer.from(base64Data, "base64");
  if (decoded.length < 12 || decoded.length > maxBytes) {
    return { ok: false, error: "Image must be a valid JPEG, PNG, or WebP file under 4MB." };
  }

  const detectedMime = detectImageMimeFromBytes(decoded);
  if (!detectedMime) {
    return { ok: false, error: "Unsupported or invalid file content. Please upload a real JPEG, PNG, or WebP image." };
  }

  if (declaredMime && declaredMime !== detectedMime) {
    return { ok: false, error: "File content does not match the declared image type." };
  }

  const ext = EXT_BY_MIME.get(detectedMime) ?? ".jpg";
  return {
    ok: true,
    mimeType: detectedMime,
    ext,
    base64Data,
    byteLength: decoded.length,
  };
}

/**
 * Generates a random non-guessable filename derived only from verified server MIME type.
 * Never trusts client-provided filenames or extensions.
 */
export function generateSafeUploadFilename(mimeType: AllowedImageMime): string {
  const ext = EXT_BY_MIME.get(mimeType) ?? ".jpg";
  return `${crypto.randomUUID()}${ext}`;
}
