import type { AgendaErrorCode, TopicSubmission } from '@/lib/meetings/agenda'
import type { DiscussionStatus, Meeting, MeetingIdea } from '@/types'

// Browser-side calls to the meeting topics API. Every failure, including a
// dropped connection (status 0), surfaces as an AgendaApiError.

export class AgendaApiError extends Error {
  constructor(
    public status: number,
    public code?: AgendaErrorCode
  ) {
    super(`Agenda API error ${status}${code ? ` (${code})` : ''}`)
    this.name = 'AgendaApiError'
  }
}

export interface AgendaData {
  meeting: Pick<Meeting, 'id' | 'title' | 'meeting_date' | 'is_open' | 'status'>
  ideas: MeetingIdea[]
}

interface ApiBody<T> {
  success?: boolean
  data?: T
  code?: AgendaErrorCode
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new AgendaApiError(0)
  }

  const body: ApiBody<T> | null = await response.json().catch(() => null)
  if (!response.ok || !body?.success) {
    throw new AgendaApiError(response.status, body?.code)
  }
  return body.data as T
}

function jsonInit(method: string, payload: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }
}

export function fetchAgenda(meetingId: string): Promise<AgendaData> {
  return request<AgendaData>(`/api/meetings/${meetingId}/ideas?_t=${Date.now()}`, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' },
  })
}

export function submitTopic(
  meetingId: string,
  input: TopicSubmission
): Promise<{ id: string; created_at: string }> {
  return request(`/api/meetings/${meetingId}/ideas`, jsonInit('POST', input))
}

export function putLike(
  meetingId: string,
  ideaId: string,
  liked: boolean
): Promise<{ likes_count: number; liked: boolean }> {
  return request(`/api/meetings/${meetingId}/ideas/${ideaId}/like`, jsonInit('PUT', { liked }))
}

export async function patchStatus(
  meetingId: string,
  ideaId: string,
  status: DiscussionStatus
): Promise<void> {
  await request<unknown>(
    `/api/meetings/${meetingId}/ideas/${ideaId}`,
    jsonInit('PATCH', { discussion_status: status })
  )
}

// Sets, replaces or (with null) removes the admin's public reply to a topic.
export function patchReply(
  meetingId: string,
  ideaId: string,
  responseText: string | null
): Promise<MeetingIdea> {
  return request<MeetingIdea>(
    `/api/meetings/${meetingId}/ideas/${ideaId}`,
    jsonInit('PATCH', { response_text: responseText })
  )
}
