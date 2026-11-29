import { createHmac, timingSafeEqual } from 'node:crypto'

// Anonymous per-device voter identity for meeting topic likes.
// The cookie holds `<uuid v4>.<signature>`: only keys this server issued are
// accepted, so a client can't mint identities to get around the like limits.
// Takes the raw cookie value so it stays testable without Next.

export const VOTER_COOKIE = 'beeri_voter'

const ONE_YEAR_SECONDS = 31536000
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SIGNATURE_CONTEXT = 'beeri-voter:'

function signature(key: string, secret: string): string {
  return createHmac('sha256', secret).update(SIGNATURE_CONTEXT + key).digest('base64url')
}

export function voterSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is required')
  }
  return secret
}

// The cookie value for a voter key
export function signVoterKey(key: string, secret: string): string {
  return `${key}.${signature(key, secret)}`
}

// Returns the plain uuid of a correctly signed cookie value, null for anything else
export function readVoterKey(raw: string | undefined, secret: string): string | null {
  if (raw === undefined) return null

  const parts = raw.split('.')
  if (parts.length !== 2) return null

  const [key, given] = parts
  if (key === undefined || given === undefined || !UUID_V4.test(key)) return null

  const expectedBytes = Buffer.from(signature(key, secret))
  const givenBytes = Buffer.from(given)
  if (givenBytes.length !== expectedBytes.length) return null

  return timingSafeEqual(givenBytes, expectedBytes) ? key : null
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
