'use client'

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { SPRING } from '../motion'
import { FOCUS_RING } from './styles'

interface SegmentedProps<T extends string> {
  /** Unique on the page: the sliding thumb is shared between this group's options only. */
  groupId: string
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  renderOption: (option: T, selected: boolean) => ReactNode
  thumbClassName: (option: T) => string
  optionClassName: (option: T, selected: boolean) => string
}

// Three options in a row; a thumb slides under the selected one. The shared
// layoutId moves it, so it follows the reading direction by itself.
export function Segmented<T extends string>({
  groupId,
  label,
  options,
  value,
  onChange,
  renderOption,
  thumbClassName,
  optionClassName,
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 rounded-ag-md bg-ag-sunken p-[3px]">
      {options.map((option) => {
        const selected = option === value
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              if (!selected) onChange(option)
            }}
            className={cn(
              'relative flex h-11 min-w-0 items-center justify-center rounded-[11px] px-1 text-sm transition-colors duration-200',
              FOCUS_RING,
              optionClassName(option, selected)
            )}
          >
            {selected && (
              <motion.span
                layoutId={`${groupId}-thumb`}
                data-thumb=""
                aria-hidden="true"
                transition={SPRING}
                className={cn('absolute inset-0 rounded-[11px] shadow-ag-1', thumbClassName(option))}
              />
            )}
            <span className="relative flex min-w-0 items-center justify-center gap-[7px]">
              {renderOption(option, selected)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
