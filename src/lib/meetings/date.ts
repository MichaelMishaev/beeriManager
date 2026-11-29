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
  // en-CA writes dates as yyyy-MM-dd
  return new Intl.DateTimeFormat('en-CA', { timeZone: MEETING_TIME_ZONE }).format(date)
}
