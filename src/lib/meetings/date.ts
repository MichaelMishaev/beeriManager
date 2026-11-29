// Meeting dates. The database column is timestamptz, so every value sent to it
// must carry its time zone.

const MEETING_TIME_ZONE = 'Asia/Jerusalem'

// A datetime-local input has no time zone: read it in the browser's zone.
export function localInputToIso(value: string): string {
  return new Date(value).toISOString()
}

/** The meeting's calendar day in Israel as yyyy-MM-dd, or null for a bad value. */
export function meetingDay(value: string): string | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: MEETING_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
    const day = `${get('year')}-${get('month')}-${get('day')}`
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
  } catch {
    return null
  }
}

const DAY_MS = 86_400_000
const COUNTDOWN_MAX_DAYS = 14

export type MeetingCountdown = { kind: 'today' } | { kind: 'tomorrow' } | { kind: 'inDays'; days: number }

// A yyyy-MM-dd day as a UTC timestamp, so day differences ignore DST.
function dayToUtc(day: string): number {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return Date.UTC(year, month - 1, date)
}

/**
 * How far the meeting is, in calendar days in Israel. Null for a past meeting,
 * one more than 14 days ahead, or a bad value.
 */
export function meetingCountdown(value: string, now: Date): MeetingCountdown | null {
  const meeting = meetingDay(value)
  if (meeting === null || Number.isNaN(now.getTime())) return null
  const today = meetingDay(now.toISOString())
  if (today === null) return null

  const days = Math.round((dayToUtc(meeting) - dayToUtc(today)) / DAY_MS)
  if (days === 0) return { kind: 'today' }
  if (days === 1) return { kind: 'tomorrow' }
  if (days >= 2 && days <= COUNTDOWN_MAX_DAYS) return { kind: 'inDays', days }
  return null
}
