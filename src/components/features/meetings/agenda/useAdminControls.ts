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

  const changeStatus = useCallback(
    (id: string, next: DiscussionStatus) => {
      const idea = ideas.find((item) => item.id === id)
      if (!idea || idea.discussion_status === next) return

      const offer: UndoOffer = { id, previous: idea.discussion_status, next }
      clearUndoTimer()
      setUndoOffer(offer)
      undoTimer.current = setTimeout(() => setUndoOffer(null), UNDO_MS)

      void saveStatus(id, next).then((saved) => {
        // Nothing to undo when the change was not saved.
        if (!saved) setUndoOffer((current) => (current === offer ? null : current))
      })
    },
    [ideas, saveStatus, clearUndoTimer]
  )

  const undo = useCallback(() => {
    if (!undoOffer) return
    clearUndoTimer()
    setUndoOffer(null)
    void saveStatus(undoOffer.id, undoOffer.previous)
  }, [undoOffer, saveStatus, clearUndoTimer])

  return { filter, setFilter, visibleIdeas, undoStatus: undoOffer?.next ?? null, changeStatus, undo }
}
