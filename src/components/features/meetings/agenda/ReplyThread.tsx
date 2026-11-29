'use client'

import { format, isThisYear, isToday } from 'date-fns'
import { he, ru } from 'date-fns/locale'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from './ui/Button'

export function formatWhen(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isToday(date)) return format(date, 'HH:mm')
  return format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy', { locale: locale === 'ru' ? ru : he })
}

// The bubble is sunken grey: the link variant's teal-600 is about 4.1:1 there, teal-700 about 6.5:1.
const ON_SUNKEN_LINK = 'text-ag-teal-700'

interface ReplyThreadProps {
  text: string
  respondedAt: string | null
  /** Admin only: edit and delete. Without it the thread is read-only. */
  actions?: { onEdit(): void; onDelete(): Promise<void> | void }
}

// The committee's public reply under a topic: one bubble across the card.
export function ReplyThread({ text, respondedAt, actions }: ReplyThreadProps) {
  const t = useTranslations('meetingAgenda.reply')
  const locale = useLocale()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const when = respondedAt ? formatWhen(respondedAt, locale) : ''
  // Without a date the line is just the label, with no dangling separator.
  const repliedText = when ? t('repliedAt', { when }) : t('repliedAt', { when: '' }).replace(/\s*·\s*$/, '')

  const remove = async () => {
    setDeleting(true)
    try {
      await actions?.onDelete()
    } finally {
      setDeleting(false)
      setConfirming(false)
    }
  }

  return (
    <div
      data-testid="reply-thread"
      className="col-span-2 rounded-[16px] border-s-[3px] border-ag-teal bg-ag-sunken px-3 pb-3 pt-2.5"
    >
      {/* Wraps on a narrow screen: the Russian line is longer than the bubble at 320px. */}
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ag-ink-2">
        <span
          aria-hidden="true"
          className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-ag-navy text-xs font-bold text-white"
        >
          {t('avatarLetter')}
        </span>
        <span className="font-semibold text-ag-ink">{t('author')}</span>
        <span className="rounded-md bg-ag-teal-100 px-1.5 py-px text-[11px] font-bold text-ag-teal-700">
          {t('official')}
        </span>
        <span className="whitespace-nowrap">
          <bdi>{repliedText}</bdi>
        </span>
      </div>

      <p className="m-0 mt-1.5 whitespace-pre-wrap text-[15px] leading-normal text-ag-ink [overflow-wrap:anywhere]">
        <bdi>{text}</bdi>
      </p>

      {actions &&
        (confirming ? (
          <div role="group" aria-label={t('deleteConfirm')} className="-mb-2 mt-1 flex flex-wrap items-center gap-x-1">
            <span className="text-sm font-medium text-ag-ink">{t('deleteConfirm')}</span>
            <Button
              variant="link"
              size="sm"
              disabled={deleting}
              onClick={() => void remove()}
              className="text-ag-danger hover:bg-ag-danger/10"
            >
              {t('delete')}
            </Button>
            <Button
              variant="link"
              size="sm"
              disabled={deleting}
              onClick={() => setConfirming(false)}
              className="text-ag-ink-2 hover:bg-ag-line"
            >
              {t('cancel')}
            </Button>
          </div>
        ) : (
          <div className="-mb-2 -ms-2.5 mt-1 flex flex-wrap items-center">
            <Button
              variant="link"
              size="sm"
              data-reply-trigger=""
              onClick={actions.onEdit}
              className={ON_SUNKEN_LINK}
            >
              {t('edit')}
            </Button>
            <Button variant="link" size="sm" onClick={() => setConfirming(true)} className={ON_SUNKEN_LINK}>
              {t('delete')}
            </Button>
          </div>
        ))}
    </div>
  )
}
