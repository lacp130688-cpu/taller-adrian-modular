/**
 * Fixed-window rate limiting over Cloudflare KV.
 *
 * WHY KV AND NOT A DURABLE OBJECT
 * KV gives one cheap, dependency-free primitive on the Workers free tier -
 * good enough for an advisory limiter. It is NOT atomic: a read-then-write
 * race under high concurrency can let a burst slip through. That is an
 * accepted trade-off for a workshop site (the goal is stopping casual abuse
 * and stray loops, not building a hardened anti-DDoS boundary); if the site
 * ever needs strict accounting, swap the adapter for a Durable Object token
 * bucket without touching the routes.
 *
 * WRITE COST
 * KV throttles writes per key (~1 write/second), so awaiting the increment
 * put on the critical path adds ~1s to every request. Production passes a
 * background scheduler (`ctx.waitUntil`) via `schedulePut`: the read stays
 * synchronous (it is the real gate) and the write stops blocking the answer.
 *
 * FAIL-CLOSED vs FAIL-OPEN
 * The MIDDLEWARE fails OPEN on purpose: rate limiting must never take the
 * whole API down because a KV read errored. This module itself is pure - it
 * only decides from what the caller reads - so the fail-open behavior lives
 * in `middleware.ts`, not here.
 */

export interface KvLike {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
}

/** Outcome of {@link FixedWindowRateLimiter.check}. */
export interface RateLimitDecision {
  /** `false` when the request is over its window budget. */
  allowed: boolean;
  /** Only present when `allowed === false`. */
  retryAfterSeconds?: number;
}

export const RATE_LIMIT_PREFIX = "rate-limit";

/**
 * Schedules a fire-and-forget KV write (production passes `ctx.waitUntil`).
 * When provided, `check` no longer awaits the increment put; the read stays
 * synchronous because it is the actual gate.
 */
export type PutScheduler = (promise: Promise<void>) => void;

/**
 * Fixed-window limiter: `limit` requests allowed per `windowSeconds`, keyed
 * by whatever the caller wants to isolate (route group + client id).
 *
 * The key is namespaced by window index so a bucket dies with its window;
 * the stored value is the running count, with `expirationTtl` letting KV
 * garbage-collect the bucket when the window rolls over.
 */
export class FixedWindowRateLimiter {
  constructor(
    private readonly kv: KvLike,
    private readonly now: () => number = Date.now
  ) {}

  async check(
    key: string,
    limit: number,
    windowSeconds: number,
    schedulePut?: PutScheduler
  ): Promise<RateLimitDecision> {
    const nowMs = this.now();
    const windowIndex = Math.floor(nowMs / 1000 / windowSeconds);
    const storageKey = `${RATE_LIMIT_PREFIX}:${windowIndex}:${key}`;

    let current = 0;
    try {
      const raw = await this.kv.get(storageKey);
      const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        current = parsed;
      }
    } catch {
      // A KV read failure here means "we do not know the count": allow the
      // request rather than leaking a storage fault into the request path.
      return { allowed: true };
    }

    if (current >= limit) {
      const elapsedSeconds = Math.floor((nowMs % (windowSeconds * 1000)) / 1000);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, windowSeconds - elapsedSeconds),
      };
    }

    const write = this.kv.put(storageKey, String(current + 1), {
      expirationTtl: windowSeconds + 1,
    });

    if (schedulePut) {
      // Non-blocking mode: production hands a background scheduler here, so
      // the increment no longer rides the critical path. The catch keeps a
      // rejected background write from surfacing as an unhandled rejection;
      // failures are ignored (fail-open, same principle as the block below).
      schedulePut(write.catch(() => undefined));
    } else {
      try {
        await write;
      } catch {
        // Same fail-open principle as the read: a counted request we could not
        // persist must not break the business call.
        return { allowed: true };
      }
    }

    return { allowed: true };
  }
}