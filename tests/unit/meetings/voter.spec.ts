import { test, expect } from '@playwright/test'
import { VOTER_COOKIE, newVoterKey, readVoterKey, voterCookieOptions } from '@/lib/meetings/voter'

const V4_UUID = '3f2b8c1e-9d4a-4f6b-8a1c-2e5d7f9b0c3a'
const V1_UUID = 'c232ab00-9414-11ec-b3c8-9f6bdeced846'

test.describe('voter cookie helper', () => {
  test('readVoterKey accepts v4 uuid only', () => {
    expect(readVoterKey(V4_UUID)).toBe(V4_UUID)
    expect(readVoterKey(undefined)).toBeNull()
    expect(readVoterKey('')).toBeNull()
    expect(readVoterKey('abc')).toBeNull()
    expect(readVoterKey(V1_UUID)).toBeNull()
  })

  test('newVoterKey returns a key that readVoterKey accepts', () => {
    const key = newVoterKey()
    expect(readVoterKey(key)).toBe(key)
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
