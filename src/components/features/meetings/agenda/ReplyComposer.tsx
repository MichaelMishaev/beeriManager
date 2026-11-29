'use client'

import { useIsPresent } from 'framer-motion'
import { Eye, Send, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { REPLY_COUNTER_THRESHOLD, REPLY_MAX_LENGTH } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { Button } from './ui/Button'
import { SCROLL_CLEAR } from './ui/styles'

interface ReplyComposerProps {
  initialText: string
  /** True when it opened because the topic was marked decided: a softer prompt. */
  nudge: boolean
  /** Resolves to true when the reply was saved. On false the text stays. */
  onSend(text: string): Promise<boolean>
  onCancel(): void
}

// The field grows with the text up to this height, then scrolls.
const MAX_FIELD_HEIGHT = 200

// The draft lives here, initialised once, so a poll never overwrites what the admin typed.
export function ReplyComposer({ initialText, nudge, onSend, onCancel }: ReplyComposerProps) {
  const t = useTranslations('meetingAgenda.reply')
  const [text, setText] = useState(initialText)
  const [missing, setMissing] = useState(false)
  const [shaking, setShaking] = useState(false)
  const [sending, setSending] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  // False while the card's Collapse is still closing this composer.
  const present = useIsPresent()
  const wasPresent = useRef(present)
  const box = useRef<HTMLDivElement>(null)
  // Whether focus was ever inside the composer. A nudge nobody touched never had it.
  const hadFocus = useRef(false)
  // Set when the composer's own cancel or publish closes it.
  const returnFocus = useRef(false)

  // The composer is leaving and focus would be lost with it: hand it back to
  // the card's reply or edit button, which is rendered again by now.
  useEffect(() => {
    if (present || !returnFocus.current) return
    returnFocus.current = false
    const card = box.current?.closest('[data-idea-id]')
    card?.querySelector<HTMLElement>('[data-reply-trigger]')?.focus({ preventScroll: true })
  }, [present])

  // Set on the element: React 18 does not pass an `inert` prop through.
  useEffect(() => {
    if (box.current) box.current.inert = !present
  }, [present])

  useEffect(() => {
    const el = field.current
    // Not while it closes: the emptied field keeps the height it had.
    if (!el || !present) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_FIELD_HEIGHT)}px`
  }, [text, present])

  useEffect(() => {
    // A nudge must not pop the keyboard over the undo bar.
    if (!nudge) field.current?.focus()
  }, [nudge])

  // Reopened before it finished closing: it is the same instance, so start over
  // like a new one instead of showing the draft that was just cancelled.
  useEffect(() => {
    const reopened = present && !wasPresent.current
    wasPresent.current = present
    if (!reopened) return
    setText(initialText)
    setMissing(false)
    if (!nudge) field.current?.focus()
  }, [present, initialText, nudge])

  const left = REPLY_MAX_LENGTH - text.length
  const showCounter = left <= REPLY_COUNTER_THRESHOLD

  const cancel = () => {
    returnFocus.current = hadFocus.current
    onCancel()
  }

  const submit = async () => {
    if (sending) return
    const trimmed = text.trim()
    if (!trimmed) {
      setMissing(true)
      setShaking(true)
      field.current?.focus()
      return
    }
    setSending(true)
    // Before the save: a saved reply closes the composer before `onSend` resolves.
    returnFocus.current = hadFocus.current
    try {
      if (!(await onSend(trimmed))) returnFocus.current = false
    } catch (error) {
      returnFocus.current = false
      throw error
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      // While it closes it is no longer a place to type: out of the accessibility tree and the tab order.
      ref={box}
      aria-hidden={present ? undefined : true}
      onAnimationEnd={() => setShaking(false)}
      onFocus={() => {
        hadFocus.current = true
      }}
      className={cn(
        // The ring follows the field only: a focused button inside shows its own ring, never both.
        'rounded-[16px] border-[1.5px] bg-ag-surface px-3 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-150 has-[textarea:focus]:ring-4',
        missing
          ? 'border-ag-danger has-[textarea:focus]:ring-ag-danger/15'
          : 'border-ag-line-strong has-[textarea:focus]:border-ag-teal has-[textarea:focus]:ring-ag-teal/15',
        shaking && 'motion-safe:animate-ag-shake'
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-ag-ink">{t(initialText !== '' ? 'editTitle' : 'composerTitle')}</div>
          <div className="mt-0.5 flex items-start gap-[5px] text-[12.5px] leading-[1.4] text-ag-ink-3">
            <Eye aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="min-w-0">{t('publicNote')}</span>
          </div>
        </div>
        <Button
          variant="quiet"
          size="sm"
          aria-label={t(nudge ? 'dismiss' : 'cancel')}
          onClick={cancel}
          className="-me-1.5 -mt-1.5 w-11 px-0"
        >
          <X aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
        </Button>
      </div>

      {/* The id goes while it closes, so a composer opening on another card is the only #reply-input. */}
      <label htmlFor={present ? 'reply-input' : undefined} className="sr-only">
        {t('inputLabel')}
      </label>
      <textarea
        id={present ? 'reply-input' : undefined}
        ref={field}
        rows={3}
        // Emptied while it closes: the saved reply is already in the thread opening
        // under it, and the same text must not be on the card twice.
        value={present ? text : ''}
        maxLength={REPLY_MAX_LENGTH}
        aria-invalid={missing}
        placeholder={present ? t(nudge ? 'nudgePlaceholder' : 'placeholder') : undefined}
        onChange={(event) => {
          setText(event.target.value)
          if (missing) setMissing(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') cancel()
        }}
        // The box around it carries the border and the focus ring; the field has neither.
        className={cn(
          'block min-h-[76px] w-full resize-none border-0 bg-transparent px-0 pb-0.5 pt-2.5 text-base leading-normal text-ag-ink shadow-none [outline:none] placeholder:text-ag-ink-3 focus:border-0 focus:ring-0 focus:[outline:none]',
          SCROLL_CLEAR
        )}
      />

      {missing && (
        <span role="alert" className="block pb-1 text-sm text-ag-danger">
          {t('required')}
        </span>
      )}

      {/* Wraps when the counter or the Russian labels need more than one line. */}
      <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
        <span
          aria-live="polite"
          className={cn('me-auto text-xs font-bold', left <= 0 ? 'text-ag-danger' : 'text-ag-sun-700')}
        >
          {showCounter && (left <= 0 ? t('limitReached') : t('charsLeft', { count: left }))}
        </span>
        <Button variant="quiet" className="px-3.5" onClick={cancel}>
          {t(nudge ? 'dismiss' : 'cancel')}
        </Button>
        {/* The name stays "send" while it saves, so the control doesn't change under a screen reader. */}
        <Button
          aria-label={t('send')}
          aria-busy={sending}
          disabled={sending}
          className="px-4"
          onClick={() => void submit()}
        >
          <Send aria-hidden="true" className="h-4 w-4 shrink-0 rtl:-scale-x-100" strokeWidth={2} />
          {sending ? <span role="status">{t('sending')}</span> : t('send')}
        </Button>
      </div>
    </div>
  )
}
