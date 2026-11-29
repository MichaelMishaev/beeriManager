'use client'

import { Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { REPLY_COUNTER_THRESHOLD, REPLY_MAX_LENGTH } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { ReplyLead, ReplyMarker } from './ReplyThread'

interface ReplyComposerProps {
  initialText: string
  /** True when it opened because the topic was marked decided: a softer prompt. */
  nudge: boolean
  /** Resolves to true when the reply was saved. On false the text stays. */
  onSend(text: string): Promise<boolean>
  onCancel(): void
}

// The draft lives here, initialised once, so a poll never overwrites what the admin typed.
export function ReplyComposer({ initialText, nudge, onSend, onCancel }: ReplyComposerProps) {
  const t = useTranslations('meetingAgenda.reply')
  const [text, setText] = useState(initialText)
  const [missing, setMissing] = useState(false)
  const [sending, setSending] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)

  // Grows with the text, up to a few lines.
  useEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  useEffect(() => {
    // A nudge must not pop the keyboard over the undo bar.
    if (!nudge) field.current?.focus()
  }, [nudge])

  const left = REPLY_MAX_LENGTH - text.length
  const showCounter = left <= REPLY_COUNTER_THRESHOLD

  const submit = async () => {
    if (sending) return
    const trimmed = text.trim()
    if (!trimmed) {
      setMissing(true)
      field.current?.focus()
      return
    }
    setSending(true)
    try {
      await onSend(trimmed)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-0.5">
      <ReplyMarker />
      <div className="flex items-end gap-2">
        <ReplyLead />
        <label htmlFor="reply-input" className="sr-only">
          {t('inputLabel')}
        </label>
        <textarea
          id="reply-input"
          ref={field}
          rows={1}
          value={text}
          maxLength={REPLY_MAX_LENGTH}
          aria-invalid={missing}
          placeholder={t(nudge ? 'nudgePlaceholder' : 'placeholder')}
          onChange={(event) => {
            setText(event.target.value)
            if (missing) setMissing(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel()
          }}
          className={cn(
            'box-border min-h-[44px] min-w-0 flex-1 resize-none rounded-[22px] border-[1.5px] bg-white px-3.5 py-2 text-base leading-normal text-[#10212B] placeholder:text-[#6B7A84] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0D98BA]',
            missing ? 'border-[#B3261E]' : 'border-[#B8C7D0]'
          )}
        />
        <button
          type="button"
          aria-label={t('send')}
          disabled={sending}
          onClick={() => void submit()}
          className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-[#003153] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA] disabled:opacity-60"
        >
          <Send aria-hidden="true" className="h-[19px] w-[19px] rtl:-scale-x-100" strokeWidth={2} />
        </button>
      </div>

      {missing && (
        <span role="alert" className="ps-[62px] text-sm text-[#B3261E]">
          {t('required')}
        </span>
      )}
      <div className="flex items-center justify-between gap-2 ps-[62px]">
        <span className="min-w-0 text-[13px] leading-[1.4] text-[#4A5B66]">
          {t('publicNote')}
          {sending && (
            <span role="status" className="font-bold text-[#003153]">
              {' · '}
              {t('sending')}
            </span>
          )}
          {showCounter && (
            <span aria-live="polite" className={cn('font-bold', left <= 0 ? 'text-[#B3261E]' : 'text-[#6B4700]')}>
              {' · '}
              {left <= 0 ? t('limitReached') : t('charsLeft', { count: left })}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] px-2.5 text-sm font-bold text-[#33444F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]"
        >
          {t(nudge ? 'dismiss' : 'cancel')}
        </button>
      </div>
    </div>
  )
}
