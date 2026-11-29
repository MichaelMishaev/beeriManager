'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UNDO_MS } from '@/lib/meetings/agenda'
import type { DiscussionStatus, MeetingIdea } from '@/types'

// Admin-only state for the meeting topics page: the status filter, and the
// undo offer that follows a status change.

export type StatusFilter = DiscussionStatus | 'all'

interface UndoOffer {
  id: string
  previous: DiscussionStatus
  next: DiscussionStatus
}

export function useAdminControls(
  ideas: readonly MeetingIdea[],
  saveStatus: (id: string, status: DiscussionStatus) => Promise<boolean>
) {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [undoOffer, setUndoOffer] = useState<UndoOffer | null>(null)
  const [replying, setReplying] = useState<{ id: string; nudge: boolean } | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearUndoTimer = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    undoTimer.current = null
  }, [])

  useEffect(() => clearUndoTimer, [clearUndoTimer])

  const visibleIdeas = useMemo(
    () => (filter === 'all' ? [...ideas] : ideas.filter((idea) => idea.discussion_status === filter)),
    [ideas, filter]
  )

  // Only one composer is open at a time: opening another replaces it, except
  // the nudge, which never takes over a composer that is already open.
  const openReply = useCallback((id: string, nudge = false) => {
    setReplying((current) => (nudge && current && current.id !== id ? current : { id, nudge }))
  }, [])

  // A save that finishes late must not close a composer opened on another card since.
  const closeReply = useCallback((id?: string) => {
    setReplying((current) => (id === undefined || current?.id === id ? null : current))
  }, [])

  const changeStatus = useCallback(
    (id: string, next: DiscussionStatus) => {
      const idea = ideas.find((item) => item.id === id)
      if (!idea || idea.discussion_status === next) return

      const offer: UndoOffer = { id, previous: idea.discussion_status, next }
      clearUndoTimer()
      setUndoOffer(offer)
      undoTimer.current = setTimeout(() => setUndoOffer(null), UNDO_MS)

      // Marking a topic handled invites a reply, but never requires one.
      if (next === 'decided' && !idea.response_text) openReply(id, true)

      void saveStatus(id, next).then((saved) => {
        // Nothing to undo when the change was not saved.
        if (!saved) setUndoOffer((current) => (current === offer ? null : current))
      })
    },
    [ideas, saveStatus, clearUndoTimer, openReply]
  )

  const undo = useCallback(() => {
    if (!undoOffer) return
    clearUndoTimer()
    setUndoOffer(null)
    // The nudge composer belonged to this status change: drop it if nothing was typed.
    if (replying?.id === undoOffer.id && replying.nudge) {
      const draft = document.getElementById('reply-input')
      if (draft instanceof HTMLTextAreaElement && draft.value.trim() === '') closeReply(undoOffer.id)
    }
    void saveStatus(undoOffer.id, undoOffer.previous)
  }, [undoOffer, replying, saveStatus, clearUndoTimer, closeReply])

  return {
    filter,
    setFilter,
    visibleIdeas,
    undoStatus: undoOffer?.next ?? null,
    changeStatus,
    undo,
    replyingId: replying?.id ?? null,
    replyNudge: replying?.nudge ?? false,
    openReply,
    closeReply,
  }
}
