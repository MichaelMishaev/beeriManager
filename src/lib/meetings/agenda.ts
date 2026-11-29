import { z } from 'zod'
import type { DiscussionStatus, Meeting, MeetingIdea } from '@/types'

// Pure agenda helpers shared by the meeting topics API and the public page.

export const TOPIC_MIN_LENGTH = 2
export const TOPIC_MAX_LENGTH = 200
export const NAME_MAX_LENGTH = 100

export const COUNTER_THRESHOLD = 40
export const POLL_INTERVAL_MS = 15000
export const LIKE_DEBOUNCE_MS = 400
export const UNDO_MS = 5000
export const JUMP_SCROLL_PX = 260

export const REPLY_MAX_LENGTH = 500
export const REPLY_COUNTER_THRESHOLD = 60

export type AgendaSort = 'new' | 'top'

export type AgendaErrorCode =
  | 'unauthorized'
  | 'validation'
  | 'not_found'
  | 'meeting_closed'
  | 'idea_closed'
  | 'admin_cannot_like'
  | 'rate_limited'
  | 'server'

// Messages are error codes, not UI text: callers map them to translations.
export const topicSubmissionSchema = z.object({
  submitter_name: z
    .string({ required_error: 'name_required', invalid_type_error: 'name_required' })
    .trim()
    .min(1, 'name_required')
    .max(NAME_MAX_LENGTH, 'name_too_long'),
  title: z
    .string({ required_error: 'topic_too_short', invalid_type_error: 'topic_too_short' })
    .trim()
    .min(TOPIC_MIN_LENGTH, 'topic_too_short')
    .max(TOPIC_MAX_LENGTH, 'topic_too_long'),
  submission_locale: z.enum(['he', 'ru']).default('he'),
})

export type TopicSubmission = z.infer<typeof topicSubmissionSchema>

// Admin edit of a topic: its status, its public reply, or both. A blank reply
// becomes null, which clears it.
export const ideaAdminUpdateSchema = z
  .object({
    discussion_status: z.enum(['pending', 'discussed', 'decided']).optional(),
    response_text: z
      .string()
      .trim()
      .max(REPLY_MAX_LENGTH, 'reply_too_long')
      .transform((value) => (value === '' ? null : value))
      .nullable()
      .optional(),
  })
  .refine((value) => value.discussion_status !== undefined || value.response_text !== undefined, {
    message: 'nothing_to_update',
  })

export type IdeaAdminUpdate = z.infer<typeof ideaAdminUpdateSchema>

export function isMeetingOpen(m: Pick<Meeting, 'is_open' | 'status'>): boolean {
  return m.is_open && m.status === 'open'
}

export function canLike(
  idea: Pick<MeetingIdea, 'discussion_status'>,
  m: Pick<Meeting, 'is_open' | 'status'>
): boolean {
  return idea.discussion_status !== 'decided' && isMeetingOpen(m)
}

function byNewest(a: Pick<MeetingIdea, 'created_at'>, b: Pick<MeetingIdea, 'created_at'>): number {
  return Date.parse(b.created_at) - Date.parse(a.created_at)
}

export function sortIdeas<T extends Pick<MeetingIdea, 'likes_count' | 'created_at'>>(
  ideas: readonly T[],
  sort: AgendaSort
): T[] {
  const sorted = [...ideas]
  if (sort === 'top') {
    return sorted.sort((a, b) => b.likes_count - a.likes_count || byNewest(a, b))
  }
  return sorted.sort(byNewest)
}

// Re-applies a remembered id order. Items missing from the snapshot (new since
// it was taken) go first; snapshot ids that no longer exist are skipped.
export function applyOrder<T extends { id: string }>(items: readonly T[], order: readonly string[]): T[] {
  const position = new Map<string, number>()
  order.forEach((id, index) => position.set(id, index))

  const unknown = items.filter((item) => !position.has(item.id))
  const known = items
    .filter((item) => position.has(item.id))
    .sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0))

  return [...unknown, ...known]
}

export function toggleLikeLocally<T extends Pick<MeetingIdea, 'likes_count' | 'liked_by_me'>>(idea: T): T {
  const liked = !idea.liked_by_me
  return {
    ...idea,
    liked_by_me: liked,
    likes_count: Math.max(0, idea.likes_count + (liked ? 1 : -1)),
  }
}

// Polled data wins, except for the like state of ideas with a like request
// still in flight: those keep the optimistic local values.
export function mergePolledIdeas(
  polled: readonly MeetingIdea[],
  local: readonly MeetingIdea[],
  pendingLikeIds: ReadonlySet<string>
): MeetingIdea[] {
  const localById = new Map(local.map((idea) => [idea.id, idea]))

  return polled.map((idea) => {
    const localIdea = pendingLikeIds.has(idea.id) ? localById.get(idea.id) : undefined
    if (!localIdea) return { ...idea }
    return { ...idea, likes_count: localIdea.likes_count, liked_by_me: localIdea.liked_by_me }
  })
}

export type StatusFilter = DiscussionStatus | 'all'

// Keeps the input order. Ids in keptIds stay visible whatever their status.
export function filterIdeas(
  ideas: readonly MeetingIdea[],
  filter: StatusFilter,
  keptIds: ReadonlySet<string>
): MeetingIdea[] {
  return ideas.filter(
    (idea) => filter === 'all' || idea.discussion_status === filter || keptIds.has(idea.id)
  )
}

export function countByStatus(ideas: readonly MeetingIdea[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { all: ideas.length, pending: 0, discussed: 0, decided: 0 }
  for (const idea of ideas) counts[idea.discussion_status] += 1
  return counts
}

/** The query parameter that points a meeting link at one topic. */
export const TOPIC_PARAM = 'topic'

/** The meeting page address without query or hash. */
export function meetingUrl(href: string): string {
  const url = new URL(href)
  return `${url.origin}${url.pathname}`
}

export function topicUrl(href: string, ideaId: string): string {
  return `${meetingUrl(href)}?${TOPIC_PARAM}=${encodeURIComponent(ideaId)}`
}
