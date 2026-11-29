'use client'

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownWideNarrow } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { AgendaSort } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import type { DiscussionStatus } from '@/types'
import { SPRING } from '../motion'
import { StatusDot } from './StatusChip'
import { FOCUS_RING } from './styles'

// The button is the 44px touch target; the pill inside it is what shows.
const TARGET = cn('group flex h-11 shrink-0 items-center rounded-full', FOCUS_RING)
const PILL =
  'inline-flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13.5px] transition-[background-color,border-color,color,transform] duration-200 group-active:scale-95'

interface ChipProps {
  pressed: boolean
  onClick: () => void
  /** Shows this status's dot before the label. */
  status?: DiscussionStatus
  count?: number
  children: ReactNode
}

export function Chip({ pressed, onClick, status, count, children }: ChipProps) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={TARGET}>
      <span
        className={cn(
          PILL,
          'font-medium',
          pressed ? 'border-ag-navy bg-ag-navy text-white' : 'border-ag-line-strong bg-ag-surface text-ag-ink-2'
        )}
      >
        {status && <StatusDot status={status} onDark={pressed} />}
        {children}
        {count !== undefined && <span className="font-bold tabular-nums opacity-80">{count}</span>}
      </span>
    </button>
  )
}

// One chip that flips between the two list orders.
export function SortChip({ value, onChange }: { value: AgendaSort; onChange: (sort: AgendaSort) => void }) {
  const t = useTranslations('meetingAgenda')
  const label = t(value === 'top' ? 'list.sortTop' : 'list.sortNew')

  return (
    <button
      type="button"
      data-testid="sort-chip"
      data-sort={value}
      aria-label={t('list.sortAria', { sort: label })}
      onClick={() => onChange(value === 'top' ? 'new' : 'top')}
      className={TARGET}
    >
      <span className={cn(PILL, 'border-transparent bg-ag-sunken font-semibold text-ag-ink')}>
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ rotate: value === 'top' ? 180 : 0 }}
          transition={SPRING}
          className="flex"
        >
          <ArrowDownWideNarrow className="h-4 w-4" />
        </motion.span>
        {label}
      </span>
    </button>
  )
}
