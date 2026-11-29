import { test, expect } from '@playwright/test'
import {
  VOTER_COOKIE,
  newVoterKey,
  readVoterKey,
  signVoterKey,
  voterCookieOptions,
  voterSecret,
} from '@/lib/meetings/voter'

const V4_UUID = '3f2b8c1e-9d4a-4f6b-8a1c-2e5d7f9b0c3a'
const OTHER_V4_UUID = '9a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d'
const V1_UUID = 'c232ab00-9414-11ec-b3c8-9f6bdeced846'
const SECRET = 'unit-test-secret'

test.describe('voter cookie helper', () => {
  test('readVoterKey accepts signed v4 uuid only', () => {
    expect(readVoterKey(signVoterKey(V4_UUID, SECRET), SECRET)).toBe(V4_UUID)
    expect(readVoterKey(undefined, SECRET)).toBeNull()
    // a correctly signed value that is not a v4 uuid is still refused
    expect(readVoterKey(signVoterKey(V1_UUID, SECRET), SECRET)).toBeNull()
    expect(readVoterKey(signVoterKey('abc', SECRET), SECRET)).toBeNull()
  })

  test('signed voter key round-trips', () => {
    const signed = signVoterKey(V4_UUID, SECRET)

    expect(signed.startsWith(`${V4_UUID}.`)).toBe(true)
    // base64url of a SHA-256 HMAC: 43 chars, no padding
    expect(signed.slice(V4_UUID.length + 1)).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(signVoterKey(V4_UUID, SECRET)).toBe(signed)
    expect(readVoterKey(signed, SECRET)).toBe(V4_UUID)
  })

  test('tampered signature is rejected', () => {
    const signed = signVoterKey(V4_UUID, SECRET)
    const sig = signed.slice(V4_UUID.length + 1)
    const flipped = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)

    expect(readVoterKey(`${V4_UUID}.${flipped}`, SECRET)).toBeNull()
    expect(readVoterKey(`${V4_UUID}.${sig.slice(0, -1)}`, SECRET)).toBeNull()
    expect(readVoterKey(`${V4_UUID}.${sig}A`, SECRET)).toBeNull()
    expect(readVoterKey(`${V4_UUID}.`, SECRET)).toBeNull()
    // a valid signature moved onto another uuid
    expect(readVoterKey(`${OTHER_V4_UUID}.${sig}`, SECRET)).toBeNull()
  })

  test('key signed with another secret is rejected', () => {
    expect(readVoterKey(signVoterKey(V4_UUID, 'another-secret'), SECRET)).toBeNull()
  })

  test('bare unsigned uuid is rejected', () => {
    expect(readVoterKey(V4_UUID, SECRET)).toBeNull()
    expect(readVoterKey(newVoterKey(), SECRET)).toBeNull()
  })

  test('garbage and empty values are rejected', () => {
    expect(readVoterKey('', SECRET)).toBeNull()
    expect(readVoterKey('.', SECRET)).toBeNull()
    expect(readVoterKey('abc', SECRET)).toBeNull()
    expect(readVoterKey('abc.def', SECRET)).toBeNull()
    expect(readVoterKey(`${V4_UUID}.not a signature!`, SECRET)).toBeNull()
    expect(readVoterKey(`${signVoterKey(V4_UUID, SECRET)}.extra`, SECRET)).toBeNull()
  })

  test('voterSecret throws when JWT_SECRET is missing', () => {
    const saved = process.env.JWT_SECRET
    try {
      delete process.env.JWT_SECRET
      expect(() => voterSecret()).toThrow()

      process.env.JWT_SECRET = ''
      expect(() => voterSecret()).toThrow()

      process.env.JWT_SECRET = SECRET
      expect(voterSecret()).toBe(SECRET)
    } finally {
      if (saved === undefined) delete process.env.JWT_SECRET
      else process.env.JWT_SECRET = saved
    }
  })

  test('newVoterKey returns a key that readVoterKey accepts once signed', () => {
    const key = newVoterKey()
    expect(readVoterKey(signVoterKey(key, SECRET), SECRET)).toBe(key)
    expect(newVoterKey()).not.toBe(key)
  })

  test('voterCookieOptions secure only in production', () => {
    expect(voterCookieOptions(true).secure).toBe(true)
    expect(voterCookieOptions(false).secure).toBe(false)
    expect(voterCookieOptions(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 31536000,
    })
    expect(VOTER_COOKIE).toBe('beeri_voter')
  })
})
