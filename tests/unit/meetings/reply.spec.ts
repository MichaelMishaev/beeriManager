import { test, expect } from '@playwright/test'
import { REPLY_MAX_LENGTH, ideaAdminUpdateSchema } from '@/lib/meetings/agenda'

test('ideaAdminUpdateSchema accepts status only', () => {
  const result = ideaAdminUpdateSchema.safeParse({ discussion_status: 'decided' })
  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data).toEqual({ discussion_status: 'decided' })
    expect('response_text' in result.data).toBe(false)
  }
})

test('ideaAdminUpdateSchema accepts reply only, trimmed', () => {
  const result = ideaAdminUpdateSchema.safeParse({ response_text: '  שלום  ' })
  expect(result.success).toBe(true)
  if (result.success) expect(result.data.response_text).toBe('שלום')
})

test('ideaAdminUpdateSchema maps blank reply to null', () => {
  const blank = ideaAdminUpdateSchema.safeParse({ response_text: '   ' })
  expect(blank.success).toBe(true)
  if (blank.success) expect(blank.data.response_text).toBeNull()

  const explicitNull = ideaAdminUpdateSchema.safeParse({ response_text: null })
  expect(explicitNull.success).toBe(true)
  if (explicitNull.success) expect(explicitNull.data.response_text).toBeNull()
})

test('ideaAdminUpdateSchema rejects 501 chars', () => {
  expect(ideaAdminUpdateSchema.safeParse({ response_text: 'א'.repeat(REPLY_MAX_LENGTH) }).success).toBe(true)

  const over = ideaAdminUpdateSchema.safeParse({ response_text: 'א'.repeat(REPLY_MAX_LENGTH + 1) })
  expect(over.success).toBe(false)
  if (!over.success) expect(over.error.issues.map((i) => i.message)).toContain('reply_too_long')
})

test('ideaAdminUpdateSchema rejects an empty body', () => {
  const result = ideaAdminUpdateSchema.safeParse({})
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues.map((i) => i.message)).toContain('nothing_to_update')
})
