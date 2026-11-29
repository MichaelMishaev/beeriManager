// Anonymous per-device voter identity for meeting topic likes.
// Takes the raw cookie value so it stays testable without Next.

export const VOTER_COOKIE = 'beeri_voter'

const ONE_YEAR_SECONDS = 31536000
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function readVoterKey(raw: string | undefined): string | null {
  return raw !== undefined && UUID_V4.test(raw) ? raw : null
}

export function newVoterKey(): string {
  return crypto.randomUUID()
}

export function voterCookieOptions(isProduction: boolean): {
  httpOnly: true
  secure: boolean
  sameSite: 'lax'
  path: '/'
  maxAge: 31536000
} {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: ONE_YEAR_SECONDS,
  }
}
