import { loadEnvConfig } from '@next/env'
import { test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { SignJWT } from 'jose'
import { ideaAdminUpdateSchema } from '../../../src/lib/meetings/agenda'
import type { DiscussionStatus, Meeting, MeetingIdea } from '../../../src/types'

// Stubbed network for the public meeting topics page. Local dev points at the
// production database, so these specs never let a request reach the real API.

export const MEETING_ID = '00000000-0000-4000-8000-00000000a9e1'

// The page clock starts here, so "today" and new topics are deterministic.
export const NOW = '2026-11-29T10:00:00Z'

function idea(
  id: string,
  title: string,
  submitter_name: string,
  discussion_status: DiscussionStatus,
  likes_count: number,
  liked_by_me: boolean,
  created_at: string,
  response_text: string | null = null,
  responded_at: string | null = null
): MeetingIdea {
  return {
    id,
    meeting_id: MEETING_ID,
    title,
    submitter_name,
    is_anonymous: false,
    discussion_status,
    likes_count,
    liked_by_me,
    response_text,
    responded_at,
    submission_locale: 'he',
    created_at,
    updated_at: created_at,
  }
}

export function buildIdeas(): MeetingIdea[] {
  return [
    idea('i1', 'אפשר להוסיף תאורה בחניה האחורית? בבקרים חשוך וילדים עוברים בין רכבים.', 'דנה לוי', 'pending', 9, false, '2026-11-29T06:40:00Z'),
    idea('i2', 'מתי יתקנו את המזגנים בכיתות ה׳? שניים לא עובדים מאז ספטמבר.', 'רונית כהן', 'discussed', 14, true, '2026-11-28T09:00:00Z', 'הועבר לאב הבית, מחכים להצעת מחיר. נעדכן עד 10.12.', '2026-11-28T12:00:00Z'),
    idea('i3', 'אפשר לפתוח חוג רובוטיקה אחרי הצהריים? יש הורים שמוכנים לעזור במימון.', 'יוסי ברק', 'pending', 4, false, '2026-11-26T09:00:00Z'),
    idea('i4', 'מה המדיניות לגבי שיעורי בית בסופ״ש בכיתות ד׳?', 'אורי שמש', 'decided', 11, false, '2026-11-24T09:00:00Z', 'ההנהלה תעביר הנחיה לצוות: עד שעה אחת של שיעורי בית בסופ״ש.', '2026-11-25T12:00:00Z'),
  ]
}

export interface StubOptions {
  meeting?: Partial<Meeting>
  ideas?: MeetingIdea[]
  /** Holds every GET answer back this long (real time). */
  getDelayMs?: number
  postStatus?: number
  putStatus?: number
  putDelayMs?: number
  patchStatus?: number
  /** Holds every PATCH answer back this long (real time). */
  patchDelayMs?: number
}

export interface StubRequest {
  method: string
  url: string
  body: unknown
  /** Wall-clock times (ms) at which the stub received and answered the request. */
  startedAt: number
  finishedAt?: number
}

export interface AgendaStub {
  requests: StubRequest[]
  setIdeas(ideas: MeetingIdea[]): void
}

const ERROR_CODES: Record<number, string> = {
  400: 'validation',
  403: 'meeting_closed',
  404: 'not_found',
  429: 'rate_limited',
}

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

function failure(route: Route, status: number): Promise<void> {
  return json(route, status, { success: false, error: 'stub error', code: ERROR_CODES[status] ?? 'server' })
}

export async function stubAgendaApi(page: Page, opts: StubOptions = {}): Promise<AgendaStub> {
  const meeting = {
    id: MEETING_ID,
    title: 'test-נושאים לשיחה עם ההנהלה',
    meeting_date: '2026-12-01T17:00:00Z',
    is_open: true,
    status: 'open',
    ...opts.meeting,
  }
  let ideas = opts.ideas ?? buildIdeas()
  let created = 0
  const requests: StubRequest[] = []

  // Safety net: any other write to the app's API is blocked, never forwarded.
  await page.route('**/api/**', (route) =>
    route.request().method() === 'GET' ? route.continue() : route.abort()
  )

  await page.route(/\/api\/meetings\/[^/]+\/ideas/, async (route) => {
    const request = route.request()
    const method = request.method()
    const { pathname } = new URL(request.url())
    const body: unknown = request.postDataJSON()
    const entry: StubRequest = { method, url: request.url(), body, startedAt: Date.now() }
    requests.push(entry)

    const ideaId = pathname.match(/\/ideas\/([^/]+)/)?.[1]

    if (method === 'GET') {
      if (opts.getDelayMs) await new Promise((resolve) => setTimeout(resolve, opts.getDelayMs))
      return json(route, 200, { success: true, data: { meeting, ideas } })
    }

    if (method === 'POST') {
      if (opts.postStatus && opts.postStatus >= 400) return failure(route, opts.postStatus)
      const input = body as { submitter_name: string; title: string }
      created += 1
      const createdAt = new Date(Date.parse(NOW) + created * 1000).toISOString()
      const topic = idea(`new-${created}`, input.title, input.submitter_name, 'pending', 0, false, createdAt)
      ideas = [...ideas, topic]
      return json(route, 201, { success: true, data: { id: topic.id, created_at: createdAt } })
    }

    if (method === 'PUT' && pathname.endsWith('/like')) {
      const respond = () => {
        entry.finishedAt = Date.now()
        if (opts.putStatus && opts.putStatus >= 400) return failure(route, opts.putStatus)
        const { liked } = body as { liked: boolean }
        let likesCount = 0
        ideas = ideas.map((item) => {
          if (item.id !== ideaId) return item
          const was = !!item.liked_by_me
          likesCount = Math.max(0, item.likes_count + (liked === was ? 0 : liked ? 1 : -1))
          return { ...item, liked_by_me: liked, likes_count: likesCount }
        })
        return json(route, 200, { success: true, data: { likes_count: likesCount, liked } })
      }
      if (opts.putDelayMs) {
        // Answer later without holding the handler; the page may be gone by then.
        setTimeout(() => void respond().catch(() => undefined), opts.putDelayMs).unref()
        return
      }
      return respond()
    }

    if (method === 'PATCH' && ideaId) {
      if (opts.patchDelayMs) await new Promise((resolve) => setTimeout(resolve, opts.patchDelayMs))
      if (opts.patchStatus && opts.patchStatus >= 400) return failure(route, opts.patchStatus)
      const parsed = ideaAdminUpdateSchema.safeParse(body)
      if (!parsed.success) {
        return json(route, 400, { success: false, error: 'נתונים לא תקינים', code: 'validation' })
      }
      const patch = parsed.data
      ideas = ideas.map((item) => {
        if (item.id !== ideaId) return item
        const next = { ...item }
        if (patch.discussion_status !== undefined) next.discussion_status = patch.discussion_status
        if (patch.response_text !== undefined) {
          next.response_text = patch.response_text
          next.responded_at = patch.response_text === null ? null : NOW
        }
        return next
      })
      return json(route, 200, { success: true, data: ideas.find((item) => item.id === ideaId) })
    }

    return failure(route, 404)
  })

  return {
    requests,
    setIdeas(next: MeetingIdea[]) {
      ideas = next
    },
  }
}

// Builds the same `auth-token` value the login route issues. Returns null when
// the secret is not configured. The secret and the token are never logged.
export async function signAdminToken(): Promise<string | null> {
  // dev mode, so it reads the same env files as `next dev`
  loadEnvConfig(process.cwd(), true)
  const secret = process.env.JWT_SECRET
  if (!secret) return null

  return new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(secret))
}

// Signs in as the admin by setting the `auth-token` cookie. Skips the test when
// the secret is not configured.
export async function loginAsAdminCookie(context: BrowserContext): Promise<void> {
  const value = await signAdminToken()
  test.skip(!value, 'JWT_SECRET missing')
  if (!value) return

  await context.addCookies([{ name: 'auth-token', value, url: 'http://localhost:4500' }])
}
