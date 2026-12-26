import type { ClientRateLimitInfo, IncrementResponse, Options, Store } from "express-rate-limit";
import { getPool } from "../../src/db/index.js";

import { logWarn } from "../utils/logger";

const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const DB_WARN_THROTTLE_MS = 60 * 1000;

let cleanupTimer: ReturnType<typeof setInterval> | null = null;
let lastDbWarnAt = 0;

function logDbFallbackWarning(err: unknown) {
  const now = Date.now();
  if (now - lastDbWarnAt >= DB_WARN_THROTTLE_MS) {
    lastDbWarnAt = now;
    const msg = err instanceof Error ? err.message : String(err);
    logWarn("rate-limit-store", `PostgreSQL unavailable, using temporary in-memory fallback: ${msg}`);
  }
}

function ensureCleanupTimer() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    void cleanupExpiredRateLimits();
  }, CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();
}

export async function cleanupExpiredRateLimits(): Promise<void> {
  try {
    await getPool().query("DELETE FROM rate_limits WHERE reset_at <= NOW()");
  } catch (err: unknown) {
    logDbFallbackWarning(err);
  }
}

export function stopRateLimitCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

/**
 * Shared PostgreSQL-backed store for express-rate-limit.
 * Works across multiple server instances and survives restarts using Neon PostgreSQL.
 * Falls back temporarily to an in-memory Map if PostgreSQL is momentarily unreachable.
 */
export class PostgresRateLimitStore implements Store {
  readonly prefix: string;
  readonly localKeys = false;
  private windowMs = 60 * 1000;
  private readonly fallback = new Map<string, { hits: number; resetAt: number }>();

  constructor(prefix: string) {
    this.prefix = `rl:${prefix}:`;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
    ensureCleanupTimer();
  }

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  private fallbackIncrement(key: string): IncrementResponse {
    const now = Date.now();
    const fk = this.fullKey(key);
    const existing = this.fallback.get(fk);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + this.windowMs;
      this.fallback.set(fk, { hits: 1, resetAt });
      // Keep fallback bounded in long outages
      if (this.fallback.size > 10_000) {
        for (const [k, v] of this.fallback.entries()) {
          if (v.resetAt <= now) this.fallback.delete(k);
        }
      }
      return { totalHits: 1, resetTime: new Date(resetAt) };
    }
    existing.hits += 1;
    return { totalHits: existing.hits, resetTime: new Date(existing.resetAt) };
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const fk = this.fullKey(key);
    try {
      const res = await getPool().query<{ hits: number; reset_at: Date | string }>(
        "SELECT hits, reset_at FROM rate_limits WHERE key = $1 AND reset_at > NOW()",
        [fk]
      );
      const row = res.rows[0];
      if (!row) return undefined;
      return {
        totalHits: Number(row.hits),
        resetTime: new Date(row.reset_at),
      };
    } catch (err: unknown) {
      logDbFallbackWarning(err);
      const existing = this.fallback.get(fk);
      if (!existing || existing.resetAt <= Date.now()) return undefined;
      return { totalHits: existing.hits, resetTime: new Date(existing.resetAt) };
    }
  }

  async increment(key: string): Promise<IncrementResponse> {
    const fk = this.fullKey(key);
    try {
      const res = await getPool().query<{ hits: number; reset_at: Date | string }>(
        `INSERT INTO rate_limits (key, hits, reset_at)
         VALUES ($1, 1, NOW() + ($2 * INTERVAL '1 millisecond'))
         ON CONFLICT (key) DO UPDATE SET
           hits = CASE WHEN rate_limits.reset_at <= NOW() THEN 1 ELSE rate_limits.hits + 1 END,
           reset_at = CASE WHEN rate_limits.reset_at <= NOW() THEN NOW() + ($2 * INTERVAL '1 millisecond') ELSE rate_limits.reset_at END
         RETURNING hits, reset_at`,
        [fk, this.windowMs]
      );
      const row = res.rows[0];
      if (!row) {
        return this.fallbackIncrement(key);
      }
      return {
        totalHits: Number(row.hits),
        resetTime: new Date(row.reset_at),
      };
    } catch (err: unknown) {
      logDbFallbackWarning(err);
      return this.fallbackIncrement(key);
    }
  }

  async decrement(key: string): Promise<void> {
    const fk = this.fullKey(key);
    try {
      await getPool().query(
        "UPDATE rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = $1 AND reset_at > NOW()",
        [fk]
      );
    } catch (err: unknown) {
      logDbFallbackWarning(err);
      const existing = this.fallback.get(fk);
      if (existing && existing.hits > 0) {
        existing.hits -= 1;
      }
    }
  }

  async resetKey(key: string): Promise<void> {
    const fk = this.fullKey(key);
    this.fallback.delete(fk);
    try {
      await getPool().query("DELETE FROM rate_limits WHERE key = $1", [fk]);
    } catch (err: unknown) {
      logDbFallbackWarning(err);
    }
  }
}
