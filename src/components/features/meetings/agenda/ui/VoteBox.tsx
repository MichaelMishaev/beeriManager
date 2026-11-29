'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ThumbsUp } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { EASE_OUT } from '../motion'
import { FOCUS_RING } from './styles'

const ROLL = {
  enter: (dir: number) => ({ y: `${dir * 100}%`, opacity: 0 }),
  rest: { y: '0%', opacity: 1 },
  exit: (dir: number) => ({ y: `${-dir * 100}%`, opacity: 0 }),
}

// A number whose digits roll up when it grows and down when it shrinks.
// The rolling digits are decoration: the sr-only span always holds exactly the
// current value, so nothing ever reads two numbers mid-roll.
export function RollingNumber({ value, testId }: { value: number; testId?: string }) {
  const previous = useRef(value)
  const dir = value < previous.current ? -1 : 1

  useEffect(() => {
    previous.current = value
  }, [value])

  return (
    <span className="text-[19px] font-bold tabular-nums leading-6">
      <span aria-hidden="true" className="relative grid h-6 overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout" custom={dir}>
          <motion.span
            key={value}
            custom={dir}
            variants={ROLL}
            initial="enter"
            animate="rest"
            exit="exit"
            transition={{ duration: 0.26, ease: EASE_OUT }}
            className="col-start-1 row-start-1 text-center"
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="sr-only" data-testid={testId}>
        {value}
      </span>
    </span>
  )
}

const BOX =
  'relative flex min-h-[78px] w-16 select-none flex-col items-center justify-center gap-0.5 self-start rounded-[16px] border-[1.5px] py-1.5'
// One line, never hyphenated: the copy is kept short enough for the 64px box.
const CAPTION = 'max-w-full whitespace-nowrap text-center text-[11px] font-medium leading-[1.2]'

interface VoteBoxProps {
  count: number
  pressed: boolean
  /** False when the topic takes no more likes: the box only shows the count. */
  enabled: boolean
  ariaLabel: string
  caption: string
  onToggle: () => void
}

export function VoteBox({ count, pressed, enabled, ariaLabel, caption, onToggle }: VoteBoxProps) {
  const [thumbPop, setThumbPop] = useState(false)
  // Counts the presses that turned the like on: each one plays the ring once.
  const [bursts, setBursts] = useState(0)

  return (
    <button
      type="button"
      data-testid="like-button"
      aria-pressed={pressed}
      aria-disabled={!enabled}
      aria-label={ariaLabel}
      onClick={() => {
        if (!enabled) return
        if (!pressed) {
          setThumbPop(true)
          setBursts((n) => n + 1)
        }
        onToggle()
      }}
      className={cn(
        BOX,
        'transition-[background-color,border-color,color,transform] duration-200',
        FOCUS_RING,
        !enabled
          ? 'cursor-default border-transparent bg-ag-sunken text-ag-ink-2'
          : pressed
            ? 'border-ag-teal-600 bg-ag-teal-600 text-white active:scale-[.93]'
            : 'border-ag-line-strong bg-ag-surface text-ag-ink-2 active:scale-[.93]'
      )}
    >
      {bursts > 0 && (
        <motion.span
          key={bursts}
          aria-hidden="true"
          initial={{ opacity: 0.7, scale: 0.9 }}
          animate={{ opacity: 0, scale: 1.18 }}
          transition={{ duration: 0.44, ease: EASE_OUT }}
          className="pointer-events-none absolute -inset-0.5 rounded-[18px] border-2 border-ag-teal"
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex origin-bottom',
          !enabled && 'opacity-55',
          thumbPop && 'motion-safe:animate-[fb-like-pop_420ms_cubic-bezier(0.17,0.89,0.32,1.28)]'
        )}
        onAnimationEnd={() => setThumbPop(false)}
      >
        <ThumbsUp className="h-5 w-5 shrink-0" fill={pressed ? 'currentColor' : 'none'} strokeWidth={pressed ? 2.25 : 1.75} />
      </span>
      <span className={pressed ? 'text-white' : 'text-ag-ink'}>
        <RollingNumber value={count} testId="like-count" />
      </span>
      {/* The call to action may break between words: in Russian it is wider than the box. */}
      <span
        data-caption=""
        className={cn(
          CAPTION,
          enabled && 'whitespace-normal',
          pressed ? 'text-white' : enabled ? 'text-ag-ink-3' : 'text-ag-ink-2'
        )}
      >
        {caption}
      </span>
    </button>
  )
}

// The admin's read-only count of parents, with the topic's place in the list.
export function AdminStat({ count, rank }: { count: number; rank?: number }) {
  const t = useTranslations('meetingAgenda')

  return (
    <div
      data-testid="like-chip"
      className={cn(BOX, 'border-transparent bg-ag-sunken text-ag-ink-2')}
    >
      {rank !== undefined && (
        <span
          data-testid="rank-badge"
          aria-label={t('admin.rank', { rank })}
          className="absolute -start-[7px] -top-[7px] grid h-[22px] min-w-[22px] place-items-center rounded-full bg-ag-navy px-[5px] text-xs font-bold text-white ring-2 ring-ag-surface"
        >
          {rank}
        </span>
      )}
      {/* The count is read out once, as a sentence, by the sr-only line below. */}
      <span aria-hidden="true" className="flex max-w-full flex-col items-center gap-0.5">
        <ThumbsUp className="h-[18px] w-[18px] shrink-0 opacity-55" strokeWidth={1.75} />
        <span className="text-ag-ink">
          <RollingNumber value={count} />
        </span>
        <span data-caption="" className={cn(CAPTION, 'text-ag-ink-2')}>
          {t('like.parentsCaption', { count })}
        </span>
      </span>
      <span className="sr-only">{t('like.count', { count })}</span>
    </div>
  )
}
