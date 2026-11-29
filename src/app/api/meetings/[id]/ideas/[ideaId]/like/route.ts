import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { verifyJWT } from '@/lib/auth/jwt'
import { canLike, isMeetingOpen, type AgendaErrorCode } from '@/lib/meetings/agenda'
import {
  clientIp,
  likeIpRateLimiter,
  likeRateLimiter,
  newVoterIpLimiter,
} from '@/lib/meetings/rate-limit'
import {
  VOTER_COOKIE,
  newVoterKey,
  readVoterKey,
  signVoterKey,
  voterCookieOptions,
  voterSecret,
} from '@/lib/meetings/voter'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

const likeBodySchema = z.object({ liked: z.boolean() })
const idSchema = z.string().uuid()

function fail(error: string, code: AgendaErrorCode, status: number) {
  return NextResponse.json({ success: false, error, code }, { status })
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string; ideaId: string } }
) {
  try {
    // Admins see counts only: a valid admin session can never like
    const token = req.cookies.get('auth-token')
    if (token && (await verifyJWT(token.value))) {
      return fail('מנהל לא יכול לסמן ״גם לי חשוב״', 'admin_cannot_like', 403)
    }

    const tooMany = () => fail('יותר מדי לחיצות, נסו שוב בעוד רגע', 'rate_limited', 429)

    // Per-address limits come first, so dropping the cookie doesn't reset them.
    // A blocked request is never issued a voter key.
    const ip = clientIp(req.headers, req.ip)
    if (!likeIpRateLimiter.hit(ip)) {
      return tooMany()
    }

    // Only a cookie this server signed counts. An unsigned or forged one is a
    // first-time device: it is charged to the new-voter limit and gets a new key.
    const secret = voterSecret()
    const existingKey = readVoterKey(req.cookies.get(VOTER_COOKIE)?.value, secret)
    if (!existingKey && !newVoterIpLimiter.hit(ip)) {
      return tooMany()
    }
    const voterKey = existingKey ?? newVoterKey()

    // Every response from here on hands a first-time device its voter cookie
    const withVoter = (res: NextResponse): NextResponse => {
      if (!existingKey) {
        res.cookies.set(
          VOTER_COOKIE,
          signVoterKey(voterKey, secret),
          voterCookieOptions(process.env.NODE_ENV === 'production')
        )
      }
      return res
    }

    if (!likeRateLimiter.hit(voterKey)) {
      return withVoter(tooMany())
    }

    const { id: meetingId, ideaId } = params
    if (!idSchema.safeParse(meetingId).success || !idSchema.safeParse(ideaId).success) {
      return withVoter(fail('הנושא לא נמצא', 'not_found', 404))
    }

    const supabase = await createClient()

    const [ideaResult, meetingResult] = await Promise.all([
      supabase
        .from('meeting_ideas')
        .select('id, discussion_status')
        .eq('id', ideaId)
        .eq('meeting_id', meetingId)
        .maybeSingle(),
      supabase
        .from('meetings')
        .select('id, is_open, status')
        .eq('id', meetingId)
        .maybeSingle(),
    ])

    if (ideaResult.error || meetingResult.error) {
      console.error('Idea like lookup error:', ideaResult.error || meetingResult.error)
      return withVoter(fail('שגיאה בשמירה', 'server', 500))
    }

    const idea = ideaResult.data
    const meeting = meetingResult.data
    if (!idea || !meeting) {
      return withVoter(fail('הנושא לא נמצא', 'not_found', 404))
    }

    if (!canLike(idea, meeting)) {
      return isMeetingOpen(meeting)
        ? withVoter(fail('הנושא נסגר', 'idea_closed', 403))
        : withVoter(fail('הרשימה סגורה', 'meeting_closed', 403))
    }

    const body: unknown = await req.json().catch(() => null)
    const validation = likeBodySchema.safeParse(body)
    if (!validation.success) {
      return withVoter(fail('נתונים לא תקינים', 'validation', 400))
    }
    const { liked } = validation.data

    // The unique key on (idea_id, voter_key) keeps it to one like per device;
    // un-liking removes only this device's own row.
    const { error: writeError } = liked
      ? await supabase
          .from('meeting_idea_likes')
          .upsert(
            { idea_id: ideaId, voter_key: voterKey },
            { onConflict: 'idea_id,voter_key', ignoreDuplicates: true }
          )
      : await supabase
          .from('meeting_idea_likes')
          .delete()
          .eq('idea_id', ideaId)
          .eq('voter_key', voterKey)

    if (writeError) {
      console.error('Idea like write error:', writeError)
      return withVoter(fail('שגיאה בשמירה', 'server', 500))
    }

    // likes_count is maintained by a DB trigger, so read it back
    const { data: fresh, error: countError } = await supabase
      .from('meeting_ideas')
      .select('likes_count')
      .eq('id', ideaId)
      .eq('meeting_id', meetingId)
      .maybeSingle()

    if (countError) {
      console.error('Idea likes count error:', countError)
      return withVoter(fail('שגיאה בשמירה', 'server', 500))
    }
    if (!fresh) {
      return withVoter(fail('הנושא לא נמצא', 'not_found', 404))
    }

    return withVoter(
      NextResponse.json({
        success: true,
        data: { likes_count: fresh.likes_count ?? 0, liked },
      })
    )
  } catch (error) {
    console.error('Idea like PUT error:', error)
    return fail('שגיאה בשמירה', 'server', 500)
  }
}
