'use client'

import { ArrowLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useGoBack } from '@/hooks/useGoBack'

interface Props {
  /** Where to go when the tab has no earlier page, e.g. one opened in a new tab. */
  fallbackHref: string
  className?: string
  /** Shows the label next to the arrow, not only to screen readers. */
  withText?: boolean
}

export function BackButton({ fallbackHref, className, withText = false }: Props) {
  const t = useTranslations('meetingAgenda')
  const goBack = useGoBack(fallbackHref)

  return (
    <button type="button" aria-label={t('header.back')} onClick={goBack} className={className}>
      {/* Points to the reading direction's start: right in Hebrew. */}
      <ArrowLeft aria-hidden="true" className="h-5 w-5 shrink-0 rtl:rotate-180" />
      {withText && <span>{t('header.back')}</span>}
    </button>
  )
}
