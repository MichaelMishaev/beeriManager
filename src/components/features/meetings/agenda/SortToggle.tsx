'use client'

import { useTranslations } from 'next-intl'
import type { AgendaSort } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'

interface SortToggleProps {
  value: AgendaSort
  onChange: (sort: AgendaSort) => void
  /** Overrides the default "list order" copy. */
  labels?: { group: string; new: string; top: string }
}

const OPTIONS: readonly AgendaSort[] = ['new', 'top']

export function SortToggle({ value, onChange, labels }: SortToggleProps) {
  const t = useTranslations('meetingAgenda')
  const text = labels ?? {
    group: t('list.sortLabel'),
    new: t('list.sortNew'),
    top: t('list.sortTop'),
  }

  return (
    <div role="group" aria-label={text.group} className="grid w-fit grid-cols-2 self-center rounded-[10px] bg-[#E3EAEE]">
      {OPTIONS.map((option) => {
        const selected = option === value
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option)}
            className={cn(
              'h-11 min-w-[112px] rounded-[10px] px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]',
              selected
                ? 'bg-[#003153] font-bold text-white shadow-[0_1px_3px_rgba(0,49,83,0.22)]'
                : 'bg-transparent font-medium text-[#33444F]'
            )}
          >
            {text[option]}
          </button>
        )
      })}
    </div>
  )
}
