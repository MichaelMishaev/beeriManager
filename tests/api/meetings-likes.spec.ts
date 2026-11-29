import { loadEnvConfig } from '@next/env'
import { test, expect, request as apiRequest, type APIRequestContext } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { signAdminToken } from '../e2e/meetings/fixtures'

// Integration tests for meeting topic submissions and likes, against the real
// API and the real database. Local dev points at the PRODUCTION database, so
// this file is skipped unless ALLOW_PROD_WRITE_TESTS=1 is set, and that is only
// done with the user's explicit OK.
//
// Everything it creates hangs off one meeting (`test-likes-<timestamp>`). Its id
// is generated here, before the insert, so afterAll can always delete it by that
// exact id; the cascade removes its ideas and likes.

const ALLOWED = process.env.ALLOW_PROD_WRITE_TESTS === '1'
const FALLBACK_BASE_URL = 'http://localhost:4500'
const RLS_DENIED = '42501'

test.skip(!ALLOWED, 'writes to the production DB — needs ALLOW_PROD_WRITE_TESTS=1 and user OK')

test.describe.configure({ mode: 'serial' })

let service: SupabaseClient | null = null
let meetingId: string | null = null
let meetingInserted = false
let ideaId: string | null = null
let deviceA: APIRequestContext | null = null
let deviceB: APIRequestContext | null = null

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
  // The voter cookie is only kept over plain http on localhost, and this spec
  // must never be pointed at a deployed site.
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error('meetings-likes spec only runs against a local dev server')
  }
  return url
}

function newDevice(): Promise<APIRequestContext> {
  return apiRequest.newContext({ baseURL: baseUrl() })
}

function likeUrl(): string {
  return `/api/meetings/${need(meetingId, 'meetingId')}/ideas/${need(ideaId, 'ideaId')}/like`
}

async function readIdea(): Promise<{ discussion_status: string; likes_count: number; submitter_name: string; is_anonymous: boolean }> {
  const { data, error } = await need(service, 'service client')
    .from('meeting_ideas')
    .select('discussion_status, likes_count, submitter_name, is_anonymous')
    .eq('id', need(ideaId, 'ideaId'))
    .single()
  expect(error).toBeNull()
  return data as { discussion_status: string; likes_count: number; submitter_name: string; is_anonymous: boolean }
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

  deviceA = await newDevice()
  deviceB = await newDevice()

  // The id is fixed before the insert: even if the response is lost or this
  // hook times out, afterAll knows exactly which row to delete.
  meetingId = crypto.randomUUID()
  const { error } = await service.from('meetings').insert({
    id: meetingId,
    title: `test-likes-${Date.now()}`,
    is_open: true,
    status: 'open',
    meeting_date: new Date().toISOString(),
  })

  expect(error).toBeNull()
  meetingInserted = true
})

test.afterAll(async () => {
  try {
    // The delete comes first. Exact id only; ideas and likes go with the
    // meeting through ON DELETE CASCADE.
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
    try {
      await deviceA?.dispose()
    } finally {
      await deviceB?.dispose()
    }
  }
})

test('post without a name is rejected', async () => {
  const res = await need(deviceA, 'deviceA').post(
    `/api/meetings/${need(meetingId, 'meetingId')}/ideas`,
    { data: { title: 'test-topic without a name', submission_locale: 'he' } }
  )

  expect(res.status()).toBe(400)
  const body = await res.json()
  expect(body.success).toBe(false)
  expect(body.code).toBe('validation')
})

test('post with name creates an idea', async () => {
  const res = await need(deviceA, 'deviceA').post(
    `/api/meetings/${need(meetingId, 'meetingId')}/ideas`,
    { data: { submitter_name: 'test-bot', title: 'test-topic from the likes spec', submission_locale: 'he' } }
  )

  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.success).toBe(true)
  expect(typeof body.data.id).toBe('string')
  expect(typeof body.data.created_at).toBe('string')
  ideaId = body.data.id

  const row = await readIdea()
  expect(row.submitter_name).toBe('test-bot')
  expect(row.is_anonymous).toBe(false)
  expect(row.likes_count).toBe(0)
})

test('like twice from one device counts once and sets the voter cookie', async () => {
  const device = need(deviceA, 'deviceA')

  const first = await device.put(likeUrl(), { data: { liked: true } })
  expect(first.status()).toBe(200)
  const setCookie = first.headers()['set-cookie'] ?? ''
  expect(setCookie).toContain('beeri_voter=')
  expect(setCookie).toContain('HttpOnly')
  expect((await first.json()).data).toEqual({ likes_count: 1, liked: true })

  // The context kept the cookie, so this is the same device: no new cookie, no new like.
  const second = await device.put(likeUrl(), { data: { liked: true } })
  expect(second.status()).toBe(200)
  expect(second.headers()['set-cookie'] ?? '').not.toContain('beeri_voter=')
  expect((await second.json()).data).toEqual({ likes_count: 1, liked: true })

  expect((await readIdea()).likes_count).toBe(1)
})

test('unlike returns to zero', async () => {
  const res = await need(deviceA, 'deviceA').put(likeUrl(), { data: { liked: false } })

  expect(res.status()).toBe(200)
  expect((await res.json()).data).toEqual({ likes_count: 0, liked: false })
  expect((await readIdea()).likes_count).toBe(0)
})

test('second device adds a second like', async () => {
  const first = await need(deviceA, 'deviceA').put(likeUrl(), { data: { liked: true } })
  expect(first.status()).toBe(200)
  expect((await first.json()).data).toEqual({ likes_count: 1, liked: true })

  const second = await need(deviceB, 'deviceB').put(likeUrl(), { data: { liked: true } })
  expect(second.status()).toBe(200)
  expect(second.headers()['set-cookie'] ?? '').toContain('beeri_voter=')
  expect((await second.json()).data).toEqual({ likes_count: 2, liked: true })

  expect((await readIdea()).likes_count).toBe(2)
})

test('admin cookie cannot like', async () => {
  const token = await signAdminToken()
  test.skip(!token, 'JWT_SECRET missing')
  if (!token) return

  const admin = await newDevice()
  try {
    const res = await admin.put(likeUrl(), {
      data: { liked: true },
      headers: { Cookie: `auth-token=${token}` },
    })

    expect(res.status()).toBe(403)
    expect((await res.json()).code).toBe('admin_cannot_like')
    // Refused before a voter key is issued
    expect(res.headers()['set-cookie'] ?? '').not.toContain('beeri_voter=')
  } finally {
    await admin.dispose()
  }

  expect((await readIdea()).likes_count).toBe(2)
})

test('decided idea refuses likes', async () => {
  const { error } = await need(service, 'service client')
    .from('meeting_ideas')
    .update({ discussion_status: 'decided' })
    .eq('id', need(ideaId, 'ideaId'))
  expect(error).toBeNull()

  // Neither adding nor taking back a like is possible any more
  const device = need(deviceA, 'deviceA')
  for (const liked of [false, true]) {
    const res = await device.put(likeUrl(), { data: { liked } })
    expect(res.status()).toBe(403)
    expect((await res.json()).code).toBe('idea_closed')
  }

  expect((await readIdea()).likes_count).toBe(2)
})

test('anon key cannot write meeting tables', async () => {
  const anon = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
  const id = need(ideaId, 'ideaId')

  const meeting = need(meetingId, 'meetingId')

  // Reads: these rows exist (one meeting, one idea, two likes), and with no
  // policies the anon key must see none of them.
  const reads = [
    await anon.from('meetings').select('id').eq('id', meeting),
    await anon.from('meeting_ideas').select('id').eq('id', id),
    await anon.from('meeting_idea_likes').select('id').eq('idea_id', id),
    await anon.from('meetings').select('id').limit(1),
    await anon.from('meeting_ideas').select('id').limit(1),
    await anon.from('meeting_idea_likes').select('id').limit(1),
  ]
  for (const read of reads) {
    if (read.error) expect(read.error.code).toBe(RLS_DENIED)
    expect(read.data ?? []).toHaveLength(0)
  }

  // The idea is 'decided' from the previous test, so a successful write would show.
  const update = await anon
    .from('meeting_ideas')
    .update({ discussion_status: 'pending' })
    .eq('id', id)
    .select('id')
  if (update.error) expect(update.error.code).toBe(RLS_DENIED)
  expect(update.data ?? []).toHaveLength(0)

  // Refused by row level security, not by some unrelated failure
  const insert = await anon
    .from('meeting_idea_likes')
    .insert({ idea_id: id, voter_key: `test-anon-${Date.now()}` })
  expect(insert.error?.code).toBe(RLS_DENIED)

  const row = await readIdea()
  expect(row.discussion_status).toBe('decided')
  expect(row.likes_count).toBe(2)
})
