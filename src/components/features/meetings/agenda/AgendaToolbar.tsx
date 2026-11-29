'use client'

import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { AgendaSort, StatusFilter } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { BELOW_COMPACT_BAR } from './motion'
import { Chip, SortChip } from './ui/Chip'
import { Collapse } from './ui/Collapse'
import { STATUS_ORDER, StatusChip } from './ui/StatusChip'
import { FOCUS_RING } from './ui/styles'

interface Props {
  sort: AgendaSort
  onSortChange: (sort: AgendaSort) => void
  filter: StatusFilter
  onFilterChange: (filter: StatusFilter) => void
  counts: Record<StatusFilter, number>
}

const LEGEND_ID = 'agenda-status-legend'
const FILTERS: readonly StatusFilter[] = ['all', ...STATUS_ORDER]

// A mask, not an overlay, so it never takes a tap. The end is left in Hebrew
// and right in Russian.
const END_FADE =
  'ltr:[mask-image:linear-gradient(to_left,transparent,black_1.5rem)] rtl:[mask-image:linear-gradient(to_right,transparent,black_1.5rem)]'

// The row above the list: list order, status filters and what the statuses
// mean. It sticks below the compact bar once the page scrolls.
export function AgendaToolbar({ sort, onSortChange, filter, onFilterChange, counts }: Props) {
  const t = useTranslations('meetingAgenda')
  const sentinel = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)

  useEffect(() => {
    const mark = sentinel.current
    const node = bar.current
    if (!mark || !node) return
    // The sticky offset includes the safe-area inset, so read it from the element.
    const offset = parseFloat(getComputedStyle(node).top) || 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setStuck(!entry.isIntersecting && entry.boundingClientRect.top <= offset)
      },
      { rootMargin: `-${offset}px 0px 0px 0px` }
    )
    observer.observe(mark)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      {/* Marks the row's place in the page: once it passes the sticky line, the row is stuck. */}
      <div ref={sentinel} aria-hidden="true" className="pointer-events-none -mb-px h-px" />
      <div
        ref={bar}
        data-testid="agenda-toolbar"
        data-stuck={stuck}
        className={cn(
          'sticky z-20 bg-ag-canvas/90 backdrop-blur transition-shadow duration-200',
          BELOW_COMPACT_BAR,
          stuck && 'shadow-[0_1px_0_theme(colors.ag.line.DEFAULT)]'
        )}
      >
        <div className="flex items-center pe-1">
          {/* Only the chips scroll. They fade out at the end side, as a cue that
              there is more; the padding lets the last chip clear the fade. */}
          <div
            data-testid="toolbar-chips"
            className={cn(
              'flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-[7px] pe-6 ps-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              END_FADE
            )}
          >
            <SortChip value={sort} onChange={onSortChange} />
            <span aria-hidden="true" className="h-[22px] w-px shrink-0 bg-ag-line-strong" />
            <div role="group" aria-label={t('admin.filterLabel')} className="flex shrink-0 items-center gap-2">
              {FILTERS.map((option) => (
                <Chip
                  key={option}
                  pressed={option === filter}
                  onClick={() => onFilterChange(option)}
                  status={option === 'all' ? undefined : option}
                  count={counts[option]}
                >
                  {option === 'all' ? t('admin.filterAll') : t(`status.${option}`)}
                </Chip>
              ))}
            </div>
          </div>
          <button
            type="button"
            aria-label={t('list.legendAria')}
            aria-expanded={legendOpen}
            aria-controls={LEGEND_ID}
            onClick={() => setLegendOpen((open) => !open)}
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ag-ink-3 transition-transform duration-150 active:scale-95',
              FOCUS_RING
            )}
          >
            <Info aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </div>

        <Collapse open={legendOpen}>
          <div className="px-3 pb-2">
            <ul id={LEGEND_ID} className="grid gap-1.5 rounded-ag-md border border-ag-line bg-ag-surface px-3 py-2.5 text-[13px] text-ag-ink-2">
              {STATUS_ORDER.map((status) => (
                <li key={status} className="flex items-center gap-2">
                  <StatusChip status={status} />
                  {t(`statusMeaning.${status}`)}
                </li>
              ))}
            </ul>
          </div>
        </Collapse>
      </div>
    </>
  )
}
