import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { verifyJWT } from '@/lib/auth/jwt'
import { ideaAdminUpdateSchema, type AgendaErrorCode } from '@/lib/meetings/agenda'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

interface RouteParams {
  params: Promise<{ id: string; ideaId: string }>
}

function fail(error: string, code: AgendaErrorCode, status: number) {
  return NextResponse.json({ success: false, error, code }, { status })
}

export async function PATCH(
  req: NextRequest,
  { params }: RouteParams
) {
  try {
    const token = req.cookies.get('auth-token')
    if (!token || !(await verifyJWT(token.value))) {
      return fail('נדרשת הרשאת מנהל', 'unauthorized', 401)
    }

    const { id, ideaId } = await params

    let body: unknown
    try {
      body = await req.json()
    } catch {
      return fail('נתונים לא תקינים', 'validation', 400)
    }

    const validation = ideaAdminUpdateSchema.safeParse(body)
    if (!validation.success) {
      return fail('נתונים לא תקינים', 'validation', 400)
    }

    const { discussion_status, response_text } = validation.data
    const update: {
      discussion_status?: string
      response_text?: string | null
      responded_at?: string | null
    } = {}
    if (discussion_status !== undefined) update.discussion_status = discussion_status
    if (response_text !== undefined) {
      update.response_text = response_text
      update.responded_at = response_text === null ? null : new Date().toISOString()
    }

    const supabase = await createClient()

    const { data, error } = await supabase
      .from('meeting_ideas')
      .update(update)
      .eq('id', ideaId)
      .eq('meeting_id', id)
      .select()
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return fail('הנושא לא נמצא', 'not_found', 404)
      }
      console.error('Idea update error:', error)
      return fail('שגיאה בעדכון הנושא', 'server', 500)
    }

    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('Idea PATCH error:', error)
    return fail('שגיאה בעדכון הנושא', 'server', 500)
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: RouteParams
) {
  try {
    const token = req.cookies.get('auth-token')
    if (!token || !(await verifyJWT(token.value))) {
      return NextResponse.json(
        { success: false, error: 'נדרשת הרשאת מנהל' },
        { status: 401 }
      )
    }

    const { id, ideaId } = await params
    const supabase = await createClient()

    const { error } = await supabase
      .from('meeting_ideas')
      .delete()
      .eq('id', ideaId)
      .eq('meeting_id', id)

    if (error) {
      console.error('Idea deletion error:', error)
      return NextResponse.json(
        { success: false, error: 'שגיאה במחיקת הרעיון' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'הרעיון נמחק בהצלחה'
    })
  } catch (error) {
    console.error('Idea DELETE error:', error)
    return NextResponse.json(
      { success: false, error: 'שגיאה במחיקת הרעיון' },
      { status: 500 }
    )
  }
}
