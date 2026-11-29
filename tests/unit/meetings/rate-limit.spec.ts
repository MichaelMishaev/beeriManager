import { test, expect } from '@playwright/test'
import { clientIp, createRateLimiter, newVoterIpLimiter, topicIpRateLimiter } from '@/lib/meetings/rate-limit'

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

  test('sliding window frees capacity as old hits expire', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 })

    expect(limiter.hit('a', 0)).toBe(true)
    expect(limiter.hit('a', 600)).toBe(true)
    expect(limiter.hit('a', 900)).toBe(false)
    // the hit at 0 has left the window, the one at 600 has not
    expect(limiter.hit('a', 1001)).toBe(true)
    expect(limiter.hit('a', 1002)).toBe(false)
    expect(limiter.hit('a', 1601)).toBe(true)
  })

  test('blocked hits are not recorded', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 })

    expect(limiter.hit('a', 0)).toBe(true)
    expect(limiter.hit('a', 500)).toBe(false)
    expect(limiter.hit('a', 999)).toBe(false)
    // only the hit at 0 counts; had the blocked ones counted, this would fail
    expect(limiter.hit('a', 1001)).toBe(true)
  })

  test('sweep runs at most once per window', () => {
    const limiter = createRateLimiter({ limit: 5, windowMs: 1000 })

    limiter.hit('a', 0)
    limiter.hit('b', 500)
    expect(limiter.size()).toBe(2)

    // a full window since the last sweep: expired key a is dropped
    limiter.hit('c', 1200)
    expect(limiter.size()).toBe(2)

    // b has expired by now, but the last sweep was only 400ms ago
    limiter.hit('d', 1600)
    expect(limiter.size()).toBe(3)

    // next window: b and c are dropped
    limiter.hit('e', 2200)
    expect(limiter.size()).toBe(2)
  })

  test('hard cap evicts the oldest keys', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3 })

    expect(limiter.hit('a', 0)).toBe(true)
    expect(limiter.hit('a', 1)).toBe(false)
    expect(limiter.hit('b', 2)).toBe(true)
    expect(limiter.hit('c', 3)).toBe(true)
    expect(limiter.hit('d', 4)).toBe(true)
    expect(limiter.size()).toBe(3)

    // a was evicted to make room for d, so it starts from zero again
    expect(limiter.hit('a', 5)).toBe(true)
    expect(limiter.size()).toBe(3)
    // c and d were not evicted and are still at their limit
    expect(limiter.hit('c', 6)).toBe(false)
    expect(limiter.hit('d', 7)).toBe(false)
  })
})

test.describe('configured limits', () => {
  test('one address gets 10 topics and 200 new voter keys per 10 minutes', () => {
    const ip = 'test-limits-203.0.113.9'

    for (let call = 1; call <= 10; call++) {
      expect(topicIpRateLimiter.hit(ip, 0), `topic ${call}`).toBe(true)
    }
    expect(topicIpRateLimiter.hit(ip, 599_999)).toBe(false)
    expect(topicIpRateLimiter.hit(ip, 600_001)).toBe(true)

    for (let call = 1; call <= 200; call++) {
      expect(newVoterIpLimiter.hit(ip, 0), `voter ${call}`).toBe(true)
    }
    expect(newVoterIpLimiter.hit(ip, 599_999)).toBe(false)
    expect(newVoterIpLimiter.hit(ip, 600_001)).toBe(true)
  })
})

test.describe('clientIp', () => {
  test('clientIp prefers req.ip, then the first x-forwarded-for entry, then unknown', () => {
    const forwarded = new Headers({ 'x-forwarded-for': ' 203.0.113.7 , 10.0.0.1' })

    expect(clientIp(forwarded, '198.51.100.4')).toBe('198.51.100.4')
    expect(clientIp(forwarded)).toBe('203.0.113.7')
    expect(clientIp(forwarded, '')).toBe('203.0.113.7')
    expect(clientIp(new Headers())).toBe('unknown')
    expect(clientIp(new Headers({ 'x-forwarded-for': ' ' }))).toBe('unknown')
  })
})
