import { eq, sql } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import { appData } from "../../src/db/schema.js";

// Arbitrary constant lock key for serializing user phone/email uniqueness checks in PostgreSQL.
const USER_IDENTITY_LOCK_ID = 73421901;

export function extractDigits(raw?: string | null): string {
  return String(raw || "").replace(/\D/g, "");
}

/**
 * Canonical phone comparison key so "+91 98765-43210", "919876543210",
 * "09876543210", and "9876543210" all normalize to the same key.
 */
export function normalizePhoneKey(raw?: string | null): string {
  let digits = extractDigits(raw);
  if (!digits) return "";
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 13 && digits.startsWith("091")) {
    return digits.slice(3);
  }
  return digits;
}

export function formatCanonicalPhone(raw?: string | null): string {
  const key = normalizePhoneKey(raw);
  if (!key) return "";
  if (key.length === 10) return `+91${key}`;
  return `+${key}`;
}

export function getCanonicalUserDocId(raw?: string | null): string {
  const key = normalizePhoneKey(raw);
  if (!key) return "";
  if (key.length === 10) return `user_91${key}`;
  return `user_${key}`;
}

/**
 * Lowercased, trimmed email key. Ignores legacy synthetic "@farm.app.local" placeholders.
 */
export function normalizeEmailKey(raw?: string | null): string {
  const email = String(raw || "").trim().toLowerCase();
  if (!email || email.endsWith("@farm.app.local")) return "";
  return email;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function stripSensitiveUserFields<T extends Record<string, unknown>>(userData: T): Omit<T, "pin"> {
  const { pin: _pin, ...safe } = userData;
  return safe;
}

type DbLike = Pick<typeof db, "select" | "execute">;

export async function acquireUserIdentityLock(tx: DbLike): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${USER_IDENTITY_LOCK_ID})`);
}

export interface UserConflictResult {
  phoneConflict: boolean;
  emailConflict: boolean;
  field?: "phone" | "email";
  error?: string;
}

/**
 * Fast SQL-level check for normalized phone or email conflicts in `app_data` users.
 * Matches canonical and legacy Indian formats directly inside PostgreSQL.
 */
export async function findUserConflict(
  executor: DbLike,
  params: { phone?: string | null; email?: string | null; excludeDocId?: string | null }
): Promise<UserConflictResult> {
  const targetPhoneKey = normalizePhoneKey(params.phone);
  const targetEmailKey = normalizeEmailKey(params.email);

  if (!targetPhoneKey && !targetEmailKey) {
    return { phoneConflict: false, emailConflict: false };
  }

  const canonicalPhone = targetPhoneKey ? formatCanonicalPhone(targetPhoneKey) : "";
  const phoneWith91 = targetPhoneKey && targetPhoneKey.length === 10 ? `91${targetPhoneKey}` : targetPhoneKey;
  const phoneWith0 = targetPhoneKey && targetPhoneKey.length === 10 ? `0${targetPhoneKey}` : targetPhoneKey;
  const excludeId = params.excludeDocId || "";

  // Query PostgreSQL directly — avoids pulling all users into Node RAM
  const result = await executor.execute(sql`
    SELECT
      BOOL_OR(
        ${targetPhoneKey ? sql`(
          (data::jsonb)->>'phone' = ${canonicalPhone}
          OR regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g') IN (${targetPhoneKey}, ${phoneWith91}, ${phoneWith0})
          OR regexp_replace(replace(doc_id, 'user_', ''), '\\D', '', 'g') IN (${targetPhoneKey}, ${phoneWith91}, ${phoneWith0})
        )` : sql`FALSE`}
      ) AS phone_conflict,
      BOOL_OR(
        ${targetEmailKey ? sql`(
          lower(btrim(COALESCE((data::jsonb)->>'email', ''))) = ${targetEmailKey}
        )` : sql`FALSE`}
      ) AS email_conflict
    FROM app_data
    WHERE collection = 'users'
      AND (${excludeId === ""} OR doc_id <> ${excludeId})
  `);

  const row = (result?.rows?.[0] ?? {}) as { phone_conflict?: boolean; email_conflict?: boolean };
  const phoneConflict = Boolean(row.phone_conflict);
  const emailConflict = Boolean(row.email_conflict);

  if (phoneConflict && emailConflict) {
    return {
      phoneConflict: true,
      emailConflict: true,
      field: "phone",
      error: "An account with this phone number and email address already exists. Please sign in instead.",
    };
  }
  if (phoneConflict) {
    return {
      phoneConflict: true,
      emailConflict: false,
      field: "phone",
      error: "An account with this phone number already exists. Please sign in instead.",
    };
  }
  if (emailConflict) {
    return {
      phoneConflict: false,
      emailConflict: true,
      field: "email",
      error: "An account with this email address is already registered. Please sign in or use a different email.",
    };
  }

  return { phoneConflict: false, emailConflict: false };
}

export async function findUserByPhone(
  executor: DbLike,
  rawPhone: string
): Promise<{ docId: string; data: Record<string, unknown> } | null> {
  const targetKey = normalizePhoneKey(rawPhone);
  if (!targetKey) return null;

  const cleanedDigits = extractDigits(rawPhone);
  const candidateIds = Array.from(
    new Set([
      `users:${getCanonicalUserDocId(rawPhone)}`,
      `users:user_${cleanedDigits}`,
      `users:user_${targetKey}`,
      `users:user_91${targetKey}`,
    ])
  );

  for (const id of candidateIds) {
    const [row] = await executor.select().from(appData).where(eq(appData.id, id));
    if (row) {
      try {
        return { docId: row.docId, data: JSON.parse(row.data) };
      } catch {
        // continue
      }
    }
  }

  // Fallback SQL lookup by normalized phone digits
  const phoneWith91 = targetKey.length === 10 ? `91${targetKey}` : targetKey;
  const phoneWith0 = targetKey.length === 10 ? `0${targetKey}` : targetKey;
  const res = await executor.execute(sql`
    SELECT doc_id, data
    FROM app_data
    WHERE collection = 'users'
      AND regexp_replace(COALESCE((data::jsonb)->>'phone', ''), '\\D', '', 'g') IN (${targetKey}, ${phoneWith91}, ${phoneWith0})
    LIMIT 1
  `);

  const matched = res?.rows?.[0] as { doc_id?: string; data?: string } | undefined;
  if (matched?.doc_id && typeof matched.data === "string") {
    try {
      return { docId: matched.doc_id, data: JSON.parse(matched.data) as Record<string, unknown> };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Maps a PostgreSQL unique violation (23505) on user indexes to a clear 409 response.
 */
export async function findUserByEmail(
  executor: DbLike,
  rawEmail: string
): Promise<{ docId: string; data: Record<string, unknown> } | null> {
  const emailKey = normalizeEmailKey(rawEmail);
  if (!emailKey) return null;
  const res = await executor.execute(sql`
    SELECT doc_id, data
    FROM app_data
    WHERE collection = 'users'
      AND lower(btrim(COALESCE((data::jsonb)->>'email', ''))) = ${emailKey}
    LIMIT 1
  `);
  const matched = res?.rows?.[0] as { doc_id?: string; data?: string } | undefined;
  if (matched?.doc_id && typeof matched.data === "string") {
    try {
      return { docId: matched.doc_id, data: JSON.parse(matched.data) as Record<string, unknown> };
    } catch {
      return null;
    }
  }
  return null;
}

export function mapUserUniqueViolation(err: unknown): { field: "phone" | "email"; error: string } {
  const e = err as { constraint?: string; cause?: { constraint?: string } } | null;
  const constraint = String(e?.constraint ?? e?.cause?.constraint ?? "").toLowerCase();
  if (constraint.includes("email")) {
    return {
      field: "email",
      error: "An account with this email address is already registered. Please sign in or use a different email.",
    };
  }
  return {
    field: "phone",
    error: "An account with this phone number already exists. Please sign in instead.",
  };
}
