import { test, expect } from '@playwright/test'
import { localInputToIso, meetingCountdown, meetingDay } from '../../../src/lib/meetings/date'

test.describe('meeting countdown', () => {
  // 12:00 on 29 November in Israel
  const now = new Date('2026-11-29T10:00:00Z')

  test('today, tomorrow and up to 14 days ahead', () => {
    expect(meetingCountdown('2026-11-29T17:00:00Z', now)).toEqual({ kind: 'today' })
    expect(meetingCountdown('2026-11-30T17:00:00Z', now)).toEqual({ kind: 'tomorrow' })
    expect(meetingCountdown('2026-12-01T17:00:00Z', now)).toEqual({ kind: 'inDays', days: 2 })
    expect(meetingCountdown('2026-12-13T17:00:00Z', now)).toEqual({ kind: 'inDays', days: 14 })
  })

  test('nothing for a far, past or invalid date', () => {
    expect(meetingCountdown('2026-12-14T17:00:00Z', now)).toBeNull() // 15 days
    expect(meetingCountdown('2026-11-28T17:00:00Z', now)).toBeNull() // past
    expect(meetingCountdown('not a date', now)).toBeNull()
    expect(meetingCountdown('2026-11-30T17:00:00Z', new Date(NaN))).toBeNull()
  })

  test('days are calendar days in Israel', () => {
    // 00:30 on 30 Nov in Israel: a meeting on 30 Nov is today
    expect(meetingCountdown('2026-11-30T17:00:00Z', new Date('2026-11-29T22:30:00Z'))).toEqual({ kind: 'today' })
    // across the end of DST (25 Oct 2026 in Israel)
    expect(meetingCountdown('2026-10-26T17:00:00Z', new Date('2026-10-24T10:00:00Z'))).toEqual({
      kind: 'inDays',
      days: 2,
    })
  })
})

test.describe('meeting date and time zones', () => {
  const originalTz = process.env.TZ
  test.beforeAll(() => {
    process.env.TZ = 'Asia/Jerusalem'
  })
  test.afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  test('the typed time is converted from the browser zone, in winter and summer', () => {
    expect(localInputToIso('2026-12-04T19:56')).toBe('2026-12-04T17:56:00.000Z')
    expect(localInputToIso('2026-07-04T19:56')).toBe('2026-07-04T16:56:00.000Z')
  })

  test('the meeting day is the day in Israel', () => {
    // 00:30 on 5 December in Israel
    expect(meetingDay('2026-12-04T22:30:00+00:00')).toBe('2026-12-05')
    expect(meetingDay('2026-12-04T17:56:00+00:00')).toBe('2026-12-04')
    expect(meetingDay('not a date')).toBeNull()
  })

  test('an invalid input gives null and never throws', () => {
    for (const bad of ['', '   ', 'NaN', '2026-13-45T99:99', '+275760-09-13T00:00:01Z']) {
      expect(() => meetingDay(bad)).not.toThrow()
      expect(meetingDay(bad)).toBeNull()
    }
  })
})
