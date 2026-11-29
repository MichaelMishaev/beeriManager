'use client'

import { useCallback, useMemo, useState } from 'react'
import {
  countByStatus,
  filterIdeas,
  type AgendaSort,
  type StatusFilter,
} from '@/lib/meetings/agenda'
import type { MeetingIdea } from '@/types'

const NONE: ReadonlySet<string> = new Set()

// The status filter of the meeting topics page, for parents and admins alike.
//
// A topic whose status changes while a filter is on would vanish from under the
// finger that changed it. `keep` holds it in the list until the filter or the
// sort changes.
export function useStatusFilter(ideas: readonly MeetingIdea[], sort: AgendaSort) {
  const [filter, setFilterState] = useState<StatusFilter>('all')
  const [keptIds, setKeptIds] = useState<ReadonlySet<string>>(NONE)
  const [keptForSort, setKeptForSort] = useState(sort)

  if (sort !== keptForSort) {
    setKeptForSort(sort)
    setKeptIds(NONE)
  }

  const setFilter = useCallback((next: StatusFilter) => {
    setFilterState(next)
    setKeptIds(NONE)
  }, [])

  const keep = useCallback(
    (id: string) => {
      if (filter === 'all') return
      setKeptIds((current) => (current.has(id) ? current : new Set(current).add(id)))
    },
    [filter]
  )

  const visibleIdeas = useMemo(() => filterIdeas(ideas, filter, keptIds), [ideas, filter, keptIds])
  const counts = useMemo(() => countByStatus(ideas), [ideas])

  return { filter, setFilter, visibleIdeas, counts, keep }
}
