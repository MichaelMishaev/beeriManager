'use client'

import { ArrowLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'

interface Props {
  /** Where to go when the tab has no earlier page, e.g. one opened in a new tab. */
  fallbackHref: string
  className?: string
  /** Shows the label next to the arrow, not only to screen readers. */
  withText?: boolean
}

export function BackButton({ fallbackHref, className, withText = false }: Props) {
  const t = useTranslations('meetingAgenda')
  const router = useRouter()

  // Behaves like the phone's own Back button: BackToHomeGuard has already put
  // the home page underneath a page opened straight from a WhatsApp link.
  const goBack = () => {
    if (window.history.length > 1) router.back()
    else router.push(fallbackHref)
  }

  return (
    <button type="button" aria-label={t('header.back')} onClick={goBack} className={className}>
      {/* Points to the reading direction's start: right in Hebrew. */}
      <ArrowLeft aria-hidden="true" className="h-5 w-5 shrink-0 rtl:rotate-180" />
      {withText && <span>{t('header.back')}</span>}
    </button>
  )
}
