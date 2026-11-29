'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Lock, Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { meetingCountdown, type MeetingCountdown } from '@/lib/meetings/date'
import { cn } from '@/lib/utils'
import { BackButton } from './BackButton'
import { MeetingDate } from './MeetingDate'
import { COMPACT_BAR, DUR, EASE_OUT } from './motion'
import { FOCUS_RING_ON_DARK } from './ui/styles'

interface Props {
  title: string
  meetingDate: string
  variant: 'parent' | 'admin'
  /** Where the back button leads when there is no earlier page to return to. */
  backHref: string
  onShare?: () => void
}

// On navy the teal outline is too faint, so the header's buttons use a white one.
const HEADER_RING = FOCUS_RING_ON_DARK

// The page's top: a large navy banner, and a compact bar that takes its place
// once the banner has scrolled away. The layout hides <header> elements, so the
// banner is a <div role="banner">.
export function AgendaHeader({ title, meetingDate, variant, backHref, onShare }: Props) {
  const t = useTranslations('meetingAgenda')
  const sentinel = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  const countdown = meetingCountdown(meetingDate, new Date())
  const canShare = variant === 'parent' && !!onShare

  useEffect(() => {
    const node = sentinel.current
    if (!node) return
    // Compact once only a compact bar's height of the banner is left on screen.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setCompact(!entry.isIntersecting && entry.boundingClientRect.top < 0)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const countdownText = (value: MeetingCountdown) =>
    value.kind === 'today'
      ? t('header.whenToday')
      : value.kind === 'tomorrow'
        ? t('header.whenTomorrow')
        : t('header.whenInDays', { count: value.days })

  return (
    <>
      <div
        role="banner"
        className="relative bg-gradient-to-br from-ag-navy to-ag-navy-600 pb-5 pt-[calc(1rem+env(safe-area-inset-top))] text-white"
      >
        <div className="mx-auto max-w-xl px-[18px]">
          <div className="flex min-h-[44px] items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <BackButton
                fallbackHref={backHref}
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] transition-transform duration-150 active:scale-[0.92]',
                  HEADER_RING
                )}
              />
              {variant === 'admin' ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ag-gold">
                  <Lock aria-hidden="true" className="h-[13px] w-[13px] shrink-0" />
                  {t('header.adminBadge')}
                </span>
              ) : (
                <span className="text-[13px] font-medium text-ag-sky">{t('header.committee')}</span>
              )}
            </div>
            {canShare && (
              <button
                type="button"
                aria-label={t('header.share')}
                onClick={onShare}
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] transition-transform duration-150 active:scale-[0.92]',
                  HEADER_RING
                )}
              >
                <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>

          <h1 className="mb-2.5 mt-1 text-balance text-[23px] font-semibold leading-tight [overflow-wrap:anywhere]">
            {title}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-ag-sky-100">
            <MeetingDate value={meetingDate} />
            {countdown && (
              <span
                data-testid="countdown-chip"
                className="rounded-full bg-ag-sun/[0.18] px-[9px] py-[3px] text-[12.5px] font-semibold text-ag-gold"
              >
                {countdownText(countdown)}
              </span>
            )}
            <span className="ms-auto inline-flex items-center gap-1.5 text-[12.5px]">
              <span
                aria-hidden="true"
                className="h-[7px] w-[7px] rounded-full bg-ag-live motion-safe:animate-ag-pulse"
              />
              {t('header.live')}
            </span>
          </div>
        </div>
        {/* A compact bar's height above the bottom edge, so the bar is already
            there when the toolbar below reaches its sticky line. */}
        <div aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 bottom-0', COMPACT_BAR)}>
          <div ref={sentinel} className="h-px" />
        </div>
      </div>

      <AnimatePresence>
        {compact && (
          <motion.div
            data-testid="compact-bar"
            initial={{ y: '-100%' }}
            animate={{ y: 0 }}
            exit={{ y: '-100%' }}
            transition={{ duration: DUR.base, ease: EASE_OUT }}
            className={cn(
              'fixed inset-x-0 top-0 z-40 mx-auto flex max-w-xl items-center gap-2.5 bg-ag-navy/90 px-2.5 pt-[env(safe-area-inset-top)] text-white backdrop-blur',
              COMPACT_BAR
            )}
          >
            <BackButton
              fallbackHref={backHref}
              className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', HEADER_RING)}
            />
            {/* Hidden from screen readers: the banner's h1 already says it. */}
            <p aria-hidden="true" className="min-w-0 flex-1 truncate text-base font-semibold">
              {title}
            </p>
            {canShare && (
              <button
                type="button"
                aria-label={t('header.share')}
                onClick={onShare}
                className={cn('group flex h-11 w-11 shrink-0 items-center justify-center rounded-full', HEADER_RING)}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.12] transition-transform duration-150 group-active:scale-[0.92]">
                  <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
                </span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
