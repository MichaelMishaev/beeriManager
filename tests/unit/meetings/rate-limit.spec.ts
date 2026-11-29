import { test, expect } from '@playwright/test'
import { createRateLimiter } from '@/lib/meetings/rate-limit'

test.describe('meeting like rate limiter', () => {
  test('rate limiter allows 30 per window then blocks, per key', () => {
    const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 })

    for (let call = 1; call <= 30; call++) {
      expect(limiter.hit('voter-a', 0), `call ${call}`).toBe(true)
    }

    expect(limiter.hit('voter-a', 0)).toBe(false)
    expect(limiter.hit('voter-b', 0)).toBe(true)
    expect(limiter.hit('voter-a', 60_001)).toBe(true)
  })
})
