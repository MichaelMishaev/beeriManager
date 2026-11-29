'use client'

import { useEffect, useRef, useState } from 'react'
import { TOPIC_PARAM } from '@/lib/meetings/agenda'
import type { MeetingIdea } from '@/types'

// A link with ?topic=<id> opens the page on that topic. Returns the id once it
// is in the list, and scrolls to its card once: later polls leave the reader
// where they are. An id that is not in the list is ignored.
export function useLinkedTopic(ideas: readonly MeetingIdea[]): string | null {
  const [linkedId, setLinkedId] = useState<string | null>(null)
  const scrolled = useRef(false)

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get(TOPIC_PARAM)
    setLinkedId(ideas.find((idea) => idea.id === wanted)?.id ?? null)
  }, [ideas])

  useEffect(() => {
    if (!linkedId || scrolled.current) return
    scrolled.current = true
    document.querySelector(`[data-idea-id="${CSS.escape(linkedId)}"]`)?.scrollIntoView({ block: 'center' })
  }, [linkedId])

  return linkedId
}
