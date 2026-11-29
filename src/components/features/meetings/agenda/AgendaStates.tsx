'use client'

import { CloudOff, SearchX } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { BackButton } from './BackButton'
import { FOCUS_RING, HEADER_BACK, SURFACE } from './ui/styles'

const BAR = 'rounded-full bg-ag-line motion-safe:animate-pulse'

// The page's shape while the first load is in flight: the banner and three cards.
// The back button is real, so a slow load is never a dead end.
export function AgendaSkeleton({ backHref }: { backHref: string }) {
  const t = useTranslations('meetingAgenda')

  return (
    <div data-testid="agenda-skeleton" role="status" className="min-h-screen bg-ag-canvas">
      <span className="sr-only">{t('list.loading')}</span>
      <div className="bg-gradient-to-br from-ag-navy to-ag-navy-600 pb-5 pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-xl flex-col gap-3 px-[18px]">
          <div className="flex min-h-[44px] items-center gap-2.5">
            <BackButton fallbackHref={backHref} className={HEADER_BACK} />
            <div aria-hidden="true" className="h-3.5 w-24 rounded-full bg-white/20 motion-safe:animate-pulse" />
          </div>
          <div aria-hidden="true" className="h-6 w-3/4 rounded-full bg-white/25 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-3.5 w-1/2 rounded-full bg-white/20 motion-safe:animate-pulse" />
        </div>
      </div>
      <div aria-hidden="true" className="mx-auto flex max-w-xl flex-col gap-2.5 px-3 pt-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className={cn(SURFACE, 'flex flex-col gap-3 p-4')}>
            <div className={cn(BAR, 'h-3 w-1/3')} />
            <div className={cn(BAR, 'h-4 w-full')} />
            <div className={cn(BAR, 'h-4 w-2/3')} />
          </div>
        ))}
      </div>
    </div>
  )
}

// Shown instead of the page when the meeting is missing or failed to load.
export function AgendaMessage({ kind, backHref }: { kind: 'not_found' | 'error'; backHref: string }) {
  const t = useTranslations('meetingAgenda')
  const Icon = kind === 'not_found' ? SearchX : CloudOff

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ag-canvas px-6 text-center">
      <span
        aria-hidden="true"
        className="flex h-16 w-16 items-center justify-center rounded-full bg-ag-sunken text-ag-ink-3"
      >
        <Icon className="h-7 w-7" strokeWidth={1.8} />
      </span>
      <p role="alert" className="text-base leading-normal text-ag-ink-2">
        {t(kind === 'not_found' ? 'list.notFound' : 'list.loadError')}
      </p>
      <BackButton
        fallbackHref={backHref}
        withText
        className={cn(SURFACE, FOCUS_RING, 'flex h-11 items-center gap-2 px-5 text-[15px] font-semibold text-ag-ink')}
      />
    </div>
  )
}
