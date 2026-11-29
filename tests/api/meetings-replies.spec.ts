import { loadEnvConfig } from '@next/env'
import { test, expect, request as apiRequest, type APIRequestContext } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { signAdminToken } from '../e2e/meetings/fixtures'

// Integration tests for the admin reply on meeting topics, against the real API
// and the real database. Local dev points at the PRODUCTION database, so this
// file is skipped unless ALLOW_PROD_WRITE_TESTS=1 is set, and that is only done
// with the user's explicit OK.
//
// Everything hangs off one meeting (`test-replies-<timestamp>`). Its id is
// generated here, before the insert, so afterAll can always delete it by that
// exact id; the cascade removes its ideas.

const ALLOWED = process.env.ALLOW_PROD_WRITE_TESTS === '1'
const FALLBACK_BASE_URL = 'http://localhost:4500'

test.skip(!ALLOWED, 'writes to the production DB — needs ALLOW_PROD_WRITE_TESTS=1 and user OK')

test.describe.configure({ mode: 'serial' })

interface IdeaRow {
  discussion_status: string
  response_text: string | null
  responded_at: string | null
}

let service: SupabaseClient | null = null
let meetingId: string | null = null
let meetingInserted = false
let ideaId: string | null = null
let adminCookie: string | null = null
let api: APIRequestContext | null = null

function need<T>(value: T | null, name: string): T {
  if (value === null) throw new Error(`${name} is not set up: an earlier step failed`)
  return value
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is missing`)
  return value
}

function baseUrl(): string {
  const url = test.info().project.use.baseURL ?? FALLBACK_BASE_URL
  const { hostname } = new URL(url)
  // This spec must never be pointed at a deployed site.
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error('meetings-replies spec only runs against a local dev server')
  }
  return url
}

function ideaUrl(): string {
  return `/api/meetings/${need(meetingId, 'meetingId')}/ideas/${need(ideaId, 'ideaId')}`
}

function asAdmin(): { Cookie: string } {
  return { Cookie: `auth-token=${need(adminCookie, 'adminCookie')}` }
}

async function readIdea(): Promise<IdeaRow> {
  const { data, error } = await need(service, 'service client')
    .from('meeting_ideas')
    .select('discussion_status, response_text, responded_at')
    .eq('id', need(ideaId, 'ideaId'))
    .single()
  expect(error).toBeNull()
  return data as IdeaRow
}

test.beforeAll(async () => {
  // Second line of defence: never touch the database without the gate.
  if (!ALLOWED) return
  // One meeting per run: a run without --project must not create one per project.
  test.skip(test.info().project.name !== 'chromium', 'run once, on chromium only')

  // dev mode, so it reads the same env files as `next dev`
  loadEnvConfig(process.cwd(), true)
  service = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } }
  )

  adminCookie = await signAdminToken()
  test.skip(!adminCookie, 'JWT_SECRET missing')

  api = await apiRequest.newContext({ baseURL: baseUrl() })

  // The id is fixed before the insert: even if the response is lost or this
  // hook times out, afterAll knows exactly which row to delete.
  meetingId = crypto.randomUUID()
  const { error } = await service.from('meetings').insert({
    id: meetingId,
    title: `test-replies-${Date.now()}`,
    is_open: true,
    status: 'open',
    meeting_date: new Date().toISOString(),
  })
  expect(error).toBeNull()
  meetingInserted = true

  ideaId = crypto.randomUUID()
  const idea = await service.from('meeting_ideas').insert({
    id: ideaId,
    meeting_id: meetingId,
    title: 'test-topic from the replies spec',
    submitter_name: 'test-bot',
    is_anonymous: false,
    submission_locale: 'he',
  })
  expect(idea.error).toBeNull()
})

test.afterAll(async () => {
  try {
    // The delete comes first. Exact id only; the idea goes with the meeting
    // through ON DELETE CASCADE.
    if (ALLOWED && service && meetingId) {
      const { data, error } = await service
        .from('meetings')
        .delete()
        .eq('id', meetingId)
        .select('id')
      expect(error).toBeNull()
      if (meetingInserted) expect(data ?? []).toHaveLength(1)
    }
  } finally {
    await api?.dispose()
  }
})

test('admin reply sets text and responded_at', async () => {
  const res = await need(api, 'api').patch(ideaUrl(), {
    headers: asAdmin(),
    data: { response_text: '  test-reply  ' },
  })

  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.success).toBe(true)
  expect(body.data.response_text).toBe('test-reply')
  expect(typeof body.data.responded_at).toBe('string')

  const row = await readIdea()
  expect(row.response_text).toBe('test-reply')
  expect(row.responded_at).not.toBeNull()
})

test('null clears both', async () => {
  const res = await need(api, 'api').patch(ideaUrl(), {
    headers: asAdmin(),
    data: { response_text: null },
  })

  expect(res.status()).toBe(200)
  const row = await readIdea()
  expect(row.response_text).toBeNull()
  expect(row.responded_at).toBeNull()
})

test('non-admin PATCH is 401', async () => {
  const res = await need(api, 'api').patch(ideaUrl(), { data: { response_text: 'test-nope' } })

  expect(res.status()).toBe(401)
  expect((await res.json()).code).toBe('unauthorized')
  expect((await readIdea()).response_text).toBeNull()
})

test('501 chars is 400 validation', async () => {
  const res = await need(api, 'api').patch(ideaUrl(), {
    headers: asAdmin(),
    data: { response_text: 'א'.repeat(501) },
  })

  expect(res.status()).toBe(400)
  const body = await res.json()
  expect(body.success).toBe(false)
  expect(body.code).toBe('validation')
  expect((await readIdea()).response_text).toBeNull()
})

test('status-only PATCH leaves the reply untouched', async () => {
  const set = await need(api, 'api').patch(ideaUrl(), {
    headers: asAdmin(),
    data: { response_text: 'test-kept' },
  })
  expect(set.status()).toBe(200)
  const before = await readIdea()

  const res = await need(api, 'api').patch(ideaUrl(), {
    headers: asAdmin(),
    data: { discussion_status: 'decided' },
  })
  expect(res.status()).toBe(200)

  const after = await readIdea()
  expect(after.discussion_status).toBe('decided')
  expect(after.response_text).toBe('test-kept')
  expect(after.responded_at).toBe(before.responded_at)
})
