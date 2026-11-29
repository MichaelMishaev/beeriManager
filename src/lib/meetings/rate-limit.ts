// In-memory sliding-window rate limiter. State lives in the server instance,
// so the limit is per instance, not global.

const DEFAULT_MAX_KEYS = 10_000

export interface RateLimiter {
  // true = allowed (and counted), false = over the limit (not counted)
  hit(key: string, now?: number): boolean
  // number of keys currently tracked
  size(): number
}

export function createRateLimiter(opts: {
  limit: number
  windowMs: number
  maxKeys?: number
}): RateLimiter {
  const maxKeys = Math.max(1, opts.maxKeys ?? DEFAULT_MAX_KEYS)
  const hits = new Map<string, number[]>()
  let lastSweep = Number.NEGATIVE_INFINITY

  // Drops keys whose hits have all left the window, so one-off keys don't pile up.
  function sweep(cutoff: number): void {
    hits.forEach((timestamps, key) => {
      if (timestamps.every((timestamp) => timestamp <= cutoff)) hits.delete(key)
    })
  }

  // Map iterates in insertion order, so the first keys are the oldest.
  function evictOldest(count: number): void {
    const keys = hits.keys()
    for (let removed = 0; removed < count; removed++) {
      const oldest = keys.next()
      if (oldest.done) return
      hits.delete(oldest.value)
    }
  }

  return {
    hit(key: string, now: number = Date.now()): boolean {
      const cutoff = now - opts.windowMs

      // The full sweep is O(keys): run it at most once per window
      if (now - lastSweep >= opts.windowMs) {
        sweep(cutoff)
        lastSweep = now
      }

      const recent = (hits.get(key) ?? []).filter((timestamp) => timestamp > cutoff)
      const allowed = recent.length < opts.limit
      if (allowed) recent.push(now)

      if (recent.length === 0) {
        hits.delete(key)
        return allowed
      }

      // Hard cap on memory: a new key pushes out the oldest ones
      if (!hits.has(key) && hits.size >= maxKeys) {
        evictOldest(hits.size - maxKeys + 1)
      }
      hits.set(key, recent)

      return allowed
    },

    size(): number {
      return hits.size
    },
  }
}

// Best-effort client address: the platform's value, else the first
// x-forwarded-for entry, else one shared bucket.
export function clientIp(headers: Headers, ip?: string): string {
  const direct = ip?.trim()
  if (direct) return direct

  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || 'unknown'
}

// Like changes per device
export const likeRateLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 })
// Like requests per address, whatever cookie they carry
export const likeIpRateLimiter = createRateLimiter({ limit: 120, windowMs: 60_000 })
// New voter keys issued per address
export const newVoterIpLimiter = createRateLimiter({ limit: 200, windowMs: 600_000 })
// New topics per address
export const topicIpRateLimiter = createRateLimiter({ limit: 30, windowMs: 600_000 })
