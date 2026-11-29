// In-memory sliding-window rate limiter. State lives in the server instance,
// so the limit is per instance, not global.

const SWEEP_THRESHOLD = 5000

export function createRateLimiter(opts: { limit: number; windowMs: number }): {
  hit(key: string, now?: number): boolean
} {
  const hits = new Map<string, number[]>()

  // Drops keys whose hits have all left the window, so one-off keys don't pile up.
  function sweep(cutoff: number): void {
    hits.forEach((timestamps, key) => {
      if (timestamps.every((timestamp) => timestamp <= cutoff)) hits.delete(key)
    })
  }

  return {
    // true = allowed (and counted), false = over the limit (not counted)
    hit(key: string, now: number = Date.now()): boolean {
      const cutoff = now - opts.windowMs
      if (hits.size > SWEEP_THRESHOLD) sweep(cutoff)

      const recent = (hits.get(key) ?? []).filter((timestamp) => timestamp > cutoff)
      const allowed = recent.length < opts.limit
      if (allowed) recent.push(now)

      if (recent.length > 0) hits.set(key, recent)
      else hits.delete(key)

      return allowed
    },
  }
}

export const likeRateLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 })
