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
import type { MeetingIdea } from '@/types'
import { AgendaApiError, fetchAgenda, putLike, type AgendaData } from './api'
import { loadMyIdeaIds, rememberMyIdea } from './deviceMemory'

// State for the public meeting topics page: load + 15s poll, the remembered
// list order, optimistic likes with a debounce, and the parent's own topics.

export type AgendaLoadState = 'loading' | 'ready' | 'not_found' | 'error'

type LikeState = Pick<MeetingIdea, 'likes_count'> & { liked_by_me: boolean }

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

      setMeeting(data.meeting)
      commit(mergePolledIdeas(polled, ideasRef.current, keepLocalLike), sortRef.current)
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
  const flushLike = useCallback(
    async (id: string) => {
      likeTimers.current.delete(id)
      let base = likeBase.current.get(id)
      if (!base || likeInFlight.current.has(id)) return

      likeInFlight.current.add(id)
      try {
        for (;;) {
          const idea = ideasRef.current.find((item) => item.id === id)
          if (!idea || !!idea.liked_by_me === base.liked_by_me) break
          const saved = await putLike(meetingId, id, !!idea.liked_by_me)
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

  return { loadState, meeting, ideas: orderedIdeas, sort, setSort, myIds, freshId, clearFresh, toggleLike, addSubmitted }
}
