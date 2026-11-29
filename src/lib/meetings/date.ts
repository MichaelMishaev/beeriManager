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
