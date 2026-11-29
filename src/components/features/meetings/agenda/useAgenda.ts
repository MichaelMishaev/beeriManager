'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from '@/hooks/use-toast'
import {
  LIKE_DEBOUNCE_MS,
  POLL_INTERVAL_MS,
  applyOrder,
  mergePolledIdeas,
  sortIdeas,
  toggleLikeLocally,
  type AgendaSort,
} from '@/lib/meetings/agenda'
import type { DiscussionStatus, MeetingIdea } from '@/types'
import { AgendaApiError, fetchAgenda, patchReply, patchStatus, putLike, type AgendaData } from './api'
import { loadMyIdeaIds, rememberMyIdea } from './deviceMemory'

// State for the public meeting topics page: load + 15s poll, the remembered
// list order, optimistic likes with a debounce, the parent's own topics, and
// the admin's optimistic status changes.

export type AgendaLoadState = 'loading' | 'ready' | 'not_found' | 'error'

type LikeState = Pick<MeetingIdea, 'likes_count'> & { liked_by_me: boolean }

// One per idea whose status the admin changed and a poll has not confirmed yet.
interface StatusEdit {
  /** The last status the server is known to have. */
  saved: DiscussionStatus
  /** Clock value of the newest change: only that one may roll the card back. */
  latest: number
  inFlight: number
  settledAt: number
  /** Requests for one idea are sent one after another, so they land in order. */
  queue: Promise<void>
}

// One per idea whose reply the admin changed and a poll has not confirmed yet.
interface ReplyEdit {
  inFlight: number
  settledAt: number
  /** Saves for one idea are sent one after another, so they land in order. */
  queue: Promise<void>
}

const ERROR_TOAST_MS = 4000

export function useAgenda(meetingId: string, initialSort: AgendaSort) {
  const t = useTranslations('meetingAgenda')

  const [loadState, setLoadState] = useState<AgendaLoadState>('loading')
  const [meeting, setMeeting] = useState<AgendaData['meeting'] | null>(null)
  const [ideas, setIdeas] = useState<MeetingIdea[]>([])
  const [order, setOrder] = useState<string[]>([])
  const [sort, setSortState] = useState<AgendaSort>(initialSort)
  const [myIds, setMyIds] = useState<ReadonlySet<string>>(() => new Set())
  const [freshId, setFreshId] = useState<string | null>(null)

  // Async callbacks read the latest values from refs, never from a stale render.
  const ideasRef = useRef<MeetingIdea[]>([])
  const sortRef = useRef<AgendaSort>(initialSort)

  // One counter orders polls against submits and like changes, so a poll that
  // started before one of them can tell its answer is out of date.
  const clock = useRef(0)
  const lastSubmitAt = useRef(0)
  const likeSettledAt = useRef(new Map<string, number>())

  // likeBase holds the last server-known like state of every idea whose like is
  // not settled yet (waiting for the debounce, or with a request in flight).
  const likeBase = useRef(new Map<string, LikeState>())
  const likeTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const likeInFlight = useRef(new Set<string>())
  // Every like request of this device waits its turn here, so at most one is in
  // flight. A first-time device has no voter cookie yet: two requests at once
  // would each be issued a different voter key, and one like would be orphaned.
  const likeQueue = useRef<Promise<void>>(Promise.resolve())
  const statusEdits = useRef(new Map<string, StatusEdit>())
  const replyEdits = useRef(new Map<string, ReplyEdit>())

  // The list order only changes when `resort` is given: an own like never moves a card.
  const commit = useCallback((next: MeetingIdea[], resort: AgendaSort | null) => {
    ideasRef.current = next
    setIdeas(next)
    if (resort) setOrder(sortIdeas(next, resort).map((idea) => idea.id))
  }, [])

  const refresh = useCallback(async () => {
    const startedAt = ++clock.current
    try {
      const data = await fetchAgenda(meetingId)
      // This answer may predate the parent's own new topic, and merging it
      // would drop that topic from the list. The next poll will include it.
      if (lastSubmitAt.current > startedAt) return

      const keepLocalLike = new Set(likeBase.current.keys())
      likeSettledAt.current.forEach((at, id) => {
        if (at > startedAt) keepLocalLike.add(id)
      })
      const polled = data.ideas.map((idea) => ({ ...idea, liked_by_me: !!idea.liked_by_me }))

      // A status the admin just changed also wins over an answer that may predate it.
      const localStatus = new Map<string, DiscussionStatus>()
      statusEdits.current.forEach((edit, id) => {
        const local = ideasRef.current.find((idea) => idea.id === id)
        if (local && (edit.inFlight > 0 || edit.settledAt > startedAt)) {
          localStatus.set(id, local.discussion_status)
        } else {
          statusEdits.current.delete(id)
        }
      })
      // Likewise a reply the admin just saved or deleted.
      const localReply = new Map<string, Pick<MeetingIdea, 'response_text' | 'responded_at'>>()
      replyEdits.current.forEach((edit, id) => {
        const local = ideasRef.current.find((idea) => idea.id === id)
        if (local && (edit.inFlight > 0 || edit.settledAt > startedAt)) {
          localReply.set(id, { response_text: local.response_text, responded_at: local.responded_at })
        } else {
          replyEdits.current.delete(id)
        }
      })
      const merged = mergePolledIdeas(polled, ideasRef.current, keepLocalLike).map((idea) => {
        const status = localStatus.get(idea.id)
        const reply = localReply.get(idea.id)
        return { ...idea, ...(status ? { discussion_status: status } : {}), ...reply }
      })

      setMeeting(data.meeting)
      commit(merged, sortRef.current)
      setLoadState('ready')
    } catch (error) {
      // A failed poll keeps what is on screen; only the first load shows an error.
      const failure = error instanceof AgendaApiError && error.status === 404 ? 'not_found' : 'error'
      setLoadState((current) => (current === 'ready' ? current : failure))
    }
  }, [meetingId, commit])

  useEffect(() => {
    setMyIds(loadMyIdeaIds())
    void refresh()
    const interval = setInterval(() => void refresh(), POLL_INTERVAL_MS)
    const timers = likeTimers.current
    return () => {
      clearInterval(interval)
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    }
  }, [refresh])

  const settleLike = useCallback(
    (id: string, state: LikeState) => {
      likeBase.current.delete(id)
      likeSettledAt.current.set(id, ++clock.current)
      commit(
        ideasRef.current.map((idea) => (idea.id === id ? { ...idea, ...state } : idea)),
        null
      )
    },
    [commit]
  )

  // Sends the like state the parent ended on, if it differs from what the
  // server has. Taps made while a request is in flight are sent right after it.
  // Requests for different topics go out one after another (see likeQueue).
  const flushLike = useCallback(
    async (id: string) => {
      likeTimers.current.delete(id)
      let base = likeBase.current.get(id)
      if (!base || likeInFlight.current.has(id)) return

      likeInFlight.current.add(id)
      try {
        for (;;) {
          const known = base
          // The state to send is read when the turn comes, not when it was queued.
          const turn = likeQueue.current.then(() => {
            const idea = ideasRef.current.find((item) => item.id === id)
            if (!idea || !!idea.liked_by_me === known.liked_by_me) return null
            return putLike(meetingId, id, !!idea.liked_by_me)
          })
          likeQueue.current = turn.then(
            () => undefined,
            () => undefined
          )
          const saved = await turn
          if (!saved) break
          base = { likes_count: saved.likes_count, liked_by_me: saved.liked }
          likeBase.current.set(id, base)
        }
        settleLike(id, base)
      } catch (error) {
        // Roll back to the saved server state. Toggling again would not be
        // exact, because the local toggle clamps the count at zero.
        settleLike(id, base)
        const tooFast = error instanceof AgendaApiError && error.code === 'rate_limited'
        toast({
          description: t(tooFast ? 'like.tooFast' : 'like.error'),
          variant: 'destructive',
          duration: ERROR_TOAST_MS,
        })
      } finally {
        likeInFlight.current.delete(id)
      }
    },
    [meetingId, settleLike, t]
  )

  const toggleLike = useCallback(
    (id: string) => {
      const idea = ideasRef.current.find((item) => item.id === id)
      if (!idea) return

      if (!likeBase.current.has(id)) {
        likeBase.current.set(id, { likes_count: idea.likes_count, liked_by_me: !!idea.liked_by_me })
      }
      commit(
        ideasRef.current.map((item) => (item.id === id ? toggleLikeLocally(item) : item)),
        null
      )

      const pending = likeTimers.current.get(id)
      if (pending) clearTimeout(pending)
      likeTimers.current.set(
        id,
        setTimeout(() => void flushLike(id), LIKE_DEBOUNCE_MS)
      )
    },
    [commit, flushLike]
  )

  // Admin only. Shows the new status at once and saves it; a failed save puts
  // the last saved status back and resolves to false.
  const changeStatus = useCallback(
    async (id: string, status: DiscussionStatus): Promise<boolean> => {
      const idea = ideasRef.current.find((item) => item.id === id)
      if (!idea || idea.discussion_status === status) return false

      const show = (next: DiscussionStatus) =>
        commit(
          ideasRef.current.map((item) => (item.id === id ? { ...item, discussion_status: next } : item)),
          null
        )

      let edit = statusEdits.current.get(id)
      if (!edit || edit.inFlight === 0) {
        edit = { saved: idea.discussion_status, latest: 0, inFlight: 0, settledAt: 0, queue: Promise.resolve() }
        statusEdits.current.set(id, edit)
      }
      const current = edit
      const turn = ++clock.current
      current.latest = turn
      current.inFlight += 1
      show(status)

      const request = current.queue.then(() => patchStatus(meetingId, id, status))
      current.queue = request.catch(() => undefined)
      try {
        await request
        current.saved = status
        return true
      } catch {
        if (current.latest === turn) show(current.saved)
        toast({ description: t('admin.statusError'), variant: 'destructive', duration: ERROR_TOAST_MS })
        return false
      } finally {
        current.inFlight -= 1
        current.settledAt = ++clock.current
      }
    },
    [meetingId, commit, t]
  )

  // Admin only. Saves (or with null, deletes) the public reply and shows what the
  // server stored. Resolves to false on failure, with the old reply left as is.
  const saveReply = useCallback(
    async (id: string, text: string | null): Promise<boolean> => {
      let edit = replyEdits.current.get(id)
      if (!edit) {
        edit = { inFlight: 0, settledAt: 0, queue: Promise.resolve() }
        replyEdits.current.set(id, edit)
      }
      const current = edit
      current.inFlight += 1

      const request = current.queue.then(() => patchReply(meetingId, id, text))
      current.queue = request.then(
        () => undefined,
        () => undefined
      )
      try {
        const row = await request
        commit(
          ideasRef.current.map((item) =>
            item.id === id
              ? { ...item, response_text: row.response_text ?? null, responded_at: row.responded_at ?? null }
              : item
          ),
          null
        )
        toast({ description: t(text === null ? 'reply.deleted' : 'reply.saved'), duration: ERROR_TOAST_MS })
        return true
      } catch {
        toast({ description: t(text === null ? 'reply.deleteError' : 'reply.saveError'), variant: 'destructive', duration: ERROR_TOAST_MS })
        return false
      } finally {
        current.inFlight -= 1
        current.settledAt = ++clock.current
      }
    },
    [meetingId, commit, t]
  )

  const setSort = useCallback((next: AgendaSort) => {
    sortRef.current = next
    setSortState(next)
    setOrder(sortIdeas(ideasRef.current, next).map((idea) => idea.id))
  }, [])

  // The parent's own new topic: shown at once, newest first, marked as theirs.
  const addSubmitted = useCallback(
    (idea: MeetingIdea) => {
      lastSubmitAt.current = ++clock.current
      rememberMyIdea(idea.id)
      setMyIds((current) => new Set(current).add(idea.id))
      setFreshId(idea.id)
      sortRef.current = 'new'
      setSortState('new')
      commit([idea, ...ideasRef.current.filter((item) => item.id !== idea.id)], 'new')
    },
    [commit]
  )

  const clearFresh = useCallback(() => setFreshId(null), [])

  const orderedIdeas = useMemo(() => applyOrder(ideas, order), [ideas, order])

  return {
    loadState,
    meeting,
    ideas: orderedIdeas,
    sort,
    setSort,
    myIds,
    freshId,
    clearFresh,
    toggleLike,
    addSubmitted,
    changeStatus,
    saveReply,
  }
}
