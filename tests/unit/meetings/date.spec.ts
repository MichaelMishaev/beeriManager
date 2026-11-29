import { test, expect } from '@playwright/test'
import { localInputToIso, meetingDay } from '../../../src/lib/meetings/date'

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
