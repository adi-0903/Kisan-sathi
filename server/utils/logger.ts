import crypto from "crypto";

const isProduction = () => process.env.NODE_ENV === "production";

/**
 * Generates a short opaque reference ID so users can report an error
 * without exposing stack traces, DB errors, or internal details.
 */
export function generateErrorId(): string {
  return `err_${crypto.randomBytes(4).toString("hex")}`;
}

/**
 * Redacts API keys, tokens, credentials in URLs, connection strings,
 * emails, and phone numbers before writing to server logs.
 */
export function redactSensitive(input: string): string {
  return String(input)
    // Query params containing secrets
    .replace(
      /([?&](?:api[-_]?key|appid|key|token|access_token|secret|password|pin|otp|code)=)[^&\s'"`)]+/gi,
      "$1[REDACTED]"
    )
    // Bearer / Basic auth headers
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi, "$1 [REDACTED]")
    // Common key prefixes
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_GOOGLE_KEY]")
    .replace(/\bxkeysib-[0-9A-Za-z_-]{15,}/g, "[REDACTED_BREVO_KEY]")
    .replace(/\bxsmtpsib-[0-9A-Za-z_-]{15,}/g, "[REDACTED_BREVO_SMTP_KEY]")
    .replace(/\b(?:sk|rnd|ghp|github_pat|AKIA)[-_]?[0-9A-Za-z]{16,}/g, "[REDACTED_TOKEN]")
    // Connection string passwords
    .replace(/(postgres(?:ql)?:\/\/[^:\s'"`]+:)[^@\s'"`]+(@)/gi, "$1[REDACTED]$2")
    .replace(/(rediss?:\/\/[^:\s'"`]*:)[^@\s'"`]+(@)/gi, "$1[REDACTED]$2")
    // Key/value secrets inside serialized text
    .replace(
      /("(?:password|pin|otp|code|idToken|apiKey|api[-_]?key|authToken|secret)"\s*:\s*")[^"]*(")/gi,
      "$1[REDACTED]$2"
    )
    // Emails
    .replace(/\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, "$1***@$2")
    // 10-15 digit phone-like sequences (avoid clobbering short numeric codes/ports)
    .replace(/\+?\b\d{10,15}\b/g, "[REDACTED_PHONE]");
}

function summarizeError(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown; status?: unknown }).code ?? (err as { status?: unknown }).status;
    const header = `${err.name}${code !== undefined ? `(${String(code)})` : ""}: ${err.message}`;
    const safeHeader = redactSensitive(header);
    if (!isProduction() && err.stack) {
      const safeStack = redactSensitive(err.stack.split("\n").slice(0, 6).join("\n"));
      return `${safeHeader}\n${safeStack}`;
    }
    return safeHeader;
  }
  return redactSensitive(String(err));
}

export function logServerError(refId: string, context: string, err: unknown): void {
  console.error(`[error] ref=${refId} ctx=${context} ${summarizeError(err)}`);
}

export function logWarn(context: string, message: string): void {
  console.warn(`[warn] ctx=${context} ${redactSensitive(message)}`);
}

export function logInfo(message: string): void {
  if (!isProduction()) {
    console.log(redactSensitive(message));
  }
}
