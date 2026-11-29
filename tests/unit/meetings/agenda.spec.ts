import { test, expect } from '@playwright/test'
import {
  applyOrder,
  canLike,
  countByStatus,
  filterIdeas,
  isMeetingOpen,
  mergePolledIdeas,
  sortIdeas,
  toggleLikeLocally,
  topicSubmissionSchema,
} from '@/lib/meetings/agenda'
import type { MeetingIdea } from '@/types'

function makeIdea(overrides: Partial<MeetingIdea> & Pick<MeetingIdea, 'id'>): MeetingIdea {
  return {
    meeting_id: 'm1',
    title: 'נושא',
    is_anonymous: false,
    discussion_status: 'pending',
    submission_locale: 'he',
    likes_count: 0,
    liked_by_me: false,
    created_at: '2026-11-20T10:00:00.000Z',
    updated_at: '2026-11-20T10:00:00.000Z',
    ...overrides,
  }
}

function firstIssueMessage(input: unknown): string | undefined {
  const result = topicSubmissionSchema.safeParse(input)
  return result.success ? undefined : result.error.issues[0]?.message
}

test('topicSubmissionSchema trims and rejects blanks', () => {
  expect(topicSubmissionSchema.safeParse({ submitter_name: '   ', title: 'נושא' }).success).toBe(false)
  expect(topicSubmissionSchema.safeParse({ submitter_name: 'דנה', title: '  א ' }).success).toBe(false) // 1 char after trim
  const ok = topicSubmissionSchema.parse({ submitter_name: '  דנה לוי ', title: '  מזגנים  ' })
  expect(ok).toEqual({ submitter_name: 'דנה לוי', title: 'מזגנים', submission_locale: 'he' })
  expect(topicSubmissionSchema.safeParse({ submitter_name: 'x'.repeat(101), title: 'ok' }).success).toBe(false)
  expect(topicSubmissionSchema.safeParse({ submitter_name: 'דנה', title: 'x'.repeat(201) }).success).toBe(false)
})

test('topicSubmissionSchema accepts the length boundaries and the ru locale', () => {
  const ok = topicSubmissionSchema.parse({
    submitter_name: 'x'.repeat(100),
    title: 'y'.repeat(200),
    submission_locale: 'ru',
  })
  expect(ok.submitter_name).toHaveLength(100)
  expect(ok.title).toHaveLength(200)
  expect(ok.submission_locale).toBe('ru')
  expect(topicSubmissionSchema.safeParse({ submitter_name: 'א', title: 'אב' }).success).toBe(true)
  expect(topicSubmissionSchema.safeParse({ submitter_name: 'דנה', title: 'נושא', submission_locale: 'en' }).success).toBe(false)
})

test('topicSubmissionSchema reports error codes as messages', () => {
  expect(firstIssueMessage({ submitter_name: '   ', title: 'נושא' })).toBe('name_required')
  expect(firstIssueMessage({ submitter_name: 'x'.repeat(101), title: 'נושא' })).toBe('name_too_long')
  expect(firstIssueMessage({ submitter_name: 'דנה', title: ' א ' })).toBe('topic_too_short')
  expect(firstIssueMessage({ submitter_name: 'דנה', title: 'x'.repeat(201) })).toBe('topic_too_long')
  expect(firstIssueMessage({ title: 'נושא' })).toBe('name_required')
  expect(firstIssueMessage({ submitter_name: 'דנה' })).toBe('topic_too_short')
})

test('sortIdeas new = created_at desc; top = likes desc then newest', () => {
  const a = makeIdea({ id: 'a', likes_count: 5, created_at: '2026-11-20T10:00:00.000Z' })
  const b = makeIdea({ id: 'b', likes_count: 9, created_at: '2026-11-21T10:00:00.000Z' })
  const c = makeIdea({ id: 'c', likes_count: 9, created_at: '2026-11-25T10:00:00.000Z' })
  const d = makeIdea({ id: 'd', likes_count: 1, created_at: '2026-11-28T10:00:00.000Z' })
  const input = [a, b, c]

  expect(sortIdeas(input, 'new').map((i) => i.id)).toEqual(['c', 'b', 'a'])
  expect(sortIdeas(input, 'top').map((i) => i.id)).toEqual(['c', 'b', 'a'])
  expect(input.map((i) => i.id)).toEqual(['a', 'b', 'c']) // input array not mutated

  // The two sorts differ once the newest idea has the fewest likes.
  expect(sortIdeas([a, b, c, d], 'new').map((i) => i.id)).toEqual(['d', 'c', 'b', 'a'])
  expect(sortIdeas([a, b, c, d], 'top').map((i) => i.id)).toEqual(['c', 'b', 'a', 'd'])
})

test('applyOrder keeps snapshot order and puts unknown ids first', () => {
  const items = [{ id: 'x' }, { id: 'y' }, { id: 'z' }]

  expect(applyOrder(items, ['z', 'x']).map((i) => i.id)).toEqual(['y', 'z', 'x'])
  expect(items.map((i) => i.id)).toEqual(['x', 'y', 'z'])
  // Ids in the snapshot that no longer exist are skipped.
  expect(applyOrder(items, ['gone', 'z', 'y', 'x']).map((i) => i.id)).toEqual(['z', 'y', 'x'])
})

test('canLike is false for decided ideas and closed meetings', () => {
  const open = { is_open: true, status: 'open' } as const

  expect(canLike({ discussion_status: 'decided' }, open)).toBe(false)
  expect(canLike({ discussion_status: 'pending' }, { is_open: false, status: 'open' })).toBe(false)
  expect(canLike({ discussion_status: 'pending' }, { is_open: true, status: 'closed' })).toBe(false)
  expect(canLike({ discussion_status: 'pending' }, open)).toBe(true)
  expect(canLike({ discussion_status: 'discussed' }, open)).toBe(true)
})

test('isMeetingOpen needs both is_open and status open', () => {
  expect(isMeetingOpen({ is_open: true, status: 'open' })).toBe(true)
  expect(isMeetingOpen({ is_open: false, status: 'open' })).toBe(false)
  expect(isMeetingOpen({ is_open: true, status: 'draft' })).toBe(false)
  expect(isMeetingOpen({ is_open: true, status: 'completed' })).toBe(false)
})

test('toggleLikeLocally flips liked_by_me and adjusts count, never below 0', () => {
  const unliked = { likes_count: 9, liked_by_me: false }

  expect(toggleLikeLocally(unliked)).toEqual({ likes_count: 10, liked_by_me: true })
  expect(unliked).toEqual({ likes_count: 9, liked_by_me: false }) // returns a new object
  expect(toggleLikeLocally({ likes_count: 10, liked_by_me: true })).toEqual({ likes_count: 9, liked_by_me: false })
  expect(toggleLikeLocally({ likes_count: 0, liked_by_me: true })).toEqual({ likes_count: 0, liked_by_me: false })
  expect(toggleLikeLocally({ likes_count: 3 })).toEqual({ likes_count: 4, liked_by_me: true })
})

test('mergePolledIdeas keeps local like state for pending ids only', () => {
  const polled = [
    makeIdea({ id: 'i1', likes_count: 9, liked_by_me: false, discussion_status: 'discussed' }),
    makeIdea({ id: 'i2', likes_count: 3, liked_by_me: false }),
  ]
  const local = [makeIdea({ id: 'i1', likes_count: 10, liked_by_me: true })]

  const withPending = mergePolledIdeas(polled, local, new Set(['i1']))
  expect(withPending.map((i) => i.id)).toEqual(['i1', 'i2']) // new polled ideas are included
  expect(withPending[0]).toMatchObject({ likes_count: 10, liked_by_me: true, discussion_status: 'discussed' })
  expect(withPending[1]).toMatchObject({ likes_count: 3, liked_by_me: false })

  const withoutPending = mergePolledIdeas(polled, local, new Set())
  expect(withoutPending[0]).toMatchObject({ likes_count: 9, liked_by_me: false })

  // A pending id with no local copy falls back to the polled idea.
  expect(mergePolledIdeas(polled, [], new Set(['i1']))[0]).toMatchObject({ likes_count: 9, liked_by_me: false })
  expect(polled[0]).toMatchObject({ likes_count: 9, liked_by_me: false })
})

test.describe('status filter', () => {
  const a = makeIdea({ id: 'a', discussion_status: 'pending' })
  const b = makeIdea({ id: 'b', discussion_status: 'discussed' })
  const c = makeIdea({ id: 'c', discussion_status: 'decided' })
  const d = makeIdea({ id: 'd', discussion_status: 'pending' })
  const ideas = [a, b, c, d]

  test('filterIdeas keeps the input order', () => {
    const all = filterIdeas(ideas, 'all', new Set())
    expect(all).toEqual([a, b, c, d])
    expect(all).not.toBe(ideas) // a new array
    expect(filterIdeas(ideas, 'pending', new Set())).toEqual([a, d])
    expect(filterIdeas(ideas, 'decided', new Set())).toEqual([c])
  })

  test('filterIdeas leaves a kept id in its place', () => {
    expect(filterIdeas(ideas, 'pending', new Set(['c']))).toEqual([a, c, d])
  })

  test('countByStatus counts every status and the total', () => {
    expect(countByStatus(ideas)).toEqual({ all: 4, pending: 2, discussed: 1, decided: 1 })
    expect(countByStatus([])).toEqual({ all: 0, pending: 0, discussed: 0, decided: 0 })
  })
})
