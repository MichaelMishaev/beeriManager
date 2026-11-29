'use client'

import { format, isThisYear, isToday } from 'date-fns'
import { he, ru } from 'date-fns/locale'
import { CornerDownLeft } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { cn } from '@/lib/utils'

export function formatWhen(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isToday(date)) return format(date, 'HH:mm')
  return format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy', { locale: locale === 'ru' ? ru : he })
}

const LINK_BUTTON =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-[10px] px-2.5 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA] disabled:opacity-50'

// The thread line and the avatar, shared by the reply and its composer.
export function ReplyLead() {
  const t = useTranslations('meetingAgenda.reply')
  return (
    <span className="flex shrink-0 items-start gap-2 self-start">
      <span
        aria-hidden="true"
        className="-mt-2 ms-2 box-border h-6 w-3.5 shrink-0 rounded-es-[10px] border-b-2 border-s-2 border-[#D0DAE0]"
      />
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#003153] text-base font-bold text-white"
      >
        {t('avatarLetter')}
      </span>
    </span>
  )
}

export function ReplyMarker() {
  const t = useTranslations('meetingAgenda.reply')
  return (
    <span className="flex items-center gap-[5px] text-[13px] font-bold text-[#4A5B66]">
      <CornerDownLeft aria-hidden="true" className="h-[15px] w-[15px] shrink-0 rtl:-scale-x-100" strokeWidth={2.4} />
      {t('marker')}
    </span>
  )
}

interface ReplyThreadProps {
  text: string
  respondedAt: string | null
  /** Admin only: edit and delete. Without it the thread is read-only. */
  actions?: { onEdit(): void; onDelete(): Promise<void> | void }
}

// The admin's public reply under a topic, in the style of a comment thread.
export function ReplyThread({ text, respondedAt, actions }: ReplyThreadProps) {
  const t = useTranslations('meetingAgenda.reply')
  const locale = useLocale()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const when = respondedAt ? formatWhen(respondedAt, locale) : ''
  // Without a date the line is just the label, with no dangling separator.
  const repliedText = when ? t('repliedAt', { when }) : t('repliedAt', { when: '' }).replace(/\s*·\s*$/, '')
  const repliedAt = <bdi>{repliedText}</bdi>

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
    <div data-testid="reply-thread" className="flex flex-col gap-0.5">
      <ReplyMarker />
      <div className="flex items-start gap-2">
        <ReplyLead />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-[3px]">
          <div className="box-border flex max-w-full flex-col gap-0.5 rounded-2xl rounded-ss-[4px] bg-[#F0F3F5] px-3 pb-2.5 pt-2">
            <span className="flex items-center gap-1.5 text-sm font-bold text-[#10212B]">
              {t('author')}
              <span className="inline-flex h-[18px] items-center rounded-full bg-[#003153] px-[7px] text-xs font-bold text-white">
                {t('adminBadge')}
              </span>
            </span>
            <p className="m-0 whitespace-pre-wrap text-[15px] leading-normal text-[#10212B] [overflow-wrap:anywhere]">
              <bdi>{text}</bdi>
            </p>
          </div>

          {actions && confirming ? (
            <div role="group" aria-label={t('deleteConfirm')} className="flex flex-wrap items-center ps-3">
              <span className="text-sm font-medium text-[#10212B]">{t('deleteConfirm')}</span>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void remove()}
                className={cn(LINK_BUTTON, 'ms-1 text-[#B3261E]')}
              >
                {t('delete')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirming(false)}
                className={cn(LINK_BUTTON, 'text-[#33444F]')}
              >
                {t('cancel')}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center">
              <span className="whitespace-nowrap ps-3 text-[13px] text-[#5E6E78]">{repliedAt}</span>
              {actions && (
                <>
                  <button type="button" onClick={actions.onEdit} className={cn(LINK_BUTTON, 'ms-1 text-[#0A6F88]')}>
                    {t('edit')}
                  </button>
                  <button type="button" onClick={() => setConfirming(true)} className={cn(LINK_BUTTON, 'text-[#4A5B66]')}>
                    {t('delete')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
