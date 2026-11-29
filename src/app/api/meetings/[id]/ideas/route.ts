import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isMeetingOpen, topicSubmissionSchema, type AgendaErrorCode } from '@/lib/meetings/agenda'
import { clientIp, topicIpRateLimiter } from '@/lib/meetings/rate-limit'
import { VOTER_COOKIE, readVoterKey, voterSecret } from '@/lib/meetings/voter'
import type { MeetingIdea } from '@/types'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

function fail(error: string, code: AgendaErrorCode, status: number, details?: string[]) {
  return NextResponse.json(
    { success: false, error, code, ...(details ? { details } : {}) },
    { status }
  )
}

// The signed voter key of this device. A missing secret means no key (nothing
// shows as liked), so the list still loads.
function currentVoterKey(req: NextRequest): string | null {
  try {
    return readVoterKey(req.cookies.get(VOTER_COOKIE)?.value, voterSecret())
  } catch (error) {
    console.error('Voter key read error:', error)
    return null
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()

    // First verify meeting exists
    const { data: meeting, error: meetingError } = await supabase
      .from('meetings')
      .select('id, title, meeting_date, description, is_open, status, ideas_count')
      .eq('id', params.id)
      .single()

    if (meetingError || !meeting) {
      return fail('הפגישה לא נמצאה', 'not_found', 404)
    }

    // Fetch all ideas for this meeting
    const { data: rows, error: ideasError } = await supabase
      .from('meeting_ideas')
      .select('*')
      .eq('meeting_id', params.id)
      .order('created_at', { ascending: true })

    if (ideasError) {
      console.error('Ideas fetch error:', ideasError)
      return fail('שגיאה בטעינת הרעיונות', 'server', 500)
    }

    const ideaRows: MeetingIdea[] = rows || []
    const ids = ideaRows.map((idea) => idea.id)
    const voterKey = currentVoterKey(req)

    // One query for everything this device ever liked (voter_key is indexed),
    // narrowed to this meeting here: the request does not grow with the list.
    // A failed lookup must not break the list: nothing shows as liked instead.
    const likedIds = new Set<string>()
    if (voterKey && ids.length > 0) {
      const { data: likes, error: likesError } = await supabase
        .from('meeting_idea_likes')
        .select('idea_id')
        .eq('voter_key', voterKey)

      if (likesError) {
        console.error('Idea likes fetch error:', likesError)
      } else {
        const inMeeting = new Set(ids)
        for (const like of likes || []) {
          if (inMeeting.has(like.idea_id)) likedIds.add(like.idea_id)
        }
      }
    }

    const ideas: MeetingIdea[] = ideaRows.map((idea) => ({
      ...idea,
      likes_count: idea.likes_count ?? 0,
      liked_by_me: likedIds.has(idea.id),
    }))

    return NextResponse.json({
      success: true,
      data: {
        meeting,
        ideas
      },
      count: ideas.length
    })
  } catch (error) {
    console.error('Meeting ideas GET error:', error)
    return fail('שגיאה בטעינת הרעיונות', 'server', 500)
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Checked before anything else, so every request from the address counts
    if (!topicIpRateLimiter.hit(clientIp(req.headers, req.ip))) {
      return fail('שלחתם הרבה נושאים, נסו שוב בעוד כמה דקות', 'rate_limited', 429)
    }

    const body: unknown = await req.json().catch(() => null)
    const validation = topicSubmissionSchema.safeParse(body)

    if (!validation.success) {
      // details are error codes (name_required, topic_too_short, ...), not UI text
      return fail(
        'נתונים לא תקינים',
        'validation',
        400,
        validation.error.issues.map((issue) => issue.message)
      )
    }

    const supabase = await createClient()

    // Verify meeting is open for submissions
    const { data: meeting, error: meetingError } = await supabase
      .from('meetings')
      .select('id, is_open, status')
      .eq('id', params.id)
      .single()

    if (meetingError || !meeting) {
      return fail('הפגישה לא נמצאה', 'not_found', 404)
    }

    if (!isMeetingOpen(meeting)) {
      return fail('הפגישה אינה פתוחה לשליחת רעיונות', 'meeting_closed', 403)
    }

    // The name is always stored: submissions are never anonymous
    const ideaData = {
      meeting_id: params.id,
      title: validation.data.title,
      submitter_name: validation.data.submitter_name,
      is_anonymous: false,
      submission_locale: validation.data.submission_locale
    }

    const { data, error } = await supabase
      .from('meeting_ideas')
      .insert([ideaData])
      .select()
      .single()

    if (error) {
      console.error('Idea creation error:', error)
      return fail('שגיאה בשליחת הרעיון', 'server', 500)
    }

    return NextResponse.json({
      success: true,
      data: {
        id: data.id,
        created_at: data.created_at
      },
      message: 'הרעיון נשלח בהצלחה. תודה על השיתוף!'
    })
  } catch (error) {
    console.error('Idea POST error:', error)
    return fail('שגיאה בשליחת הרעיון', 'server', 500)
  }
}
