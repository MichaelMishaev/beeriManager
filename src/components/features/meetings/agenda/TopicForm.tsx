'use client'

import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Check, Loader2, Plus, Send } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import {
  COUNTER_THRESHOLD,
  NAME_MAX_LENGTH,
  TOPIC_MAX_LENGTH,
  TOPIC_MIN_LENGTH,
  topicSubmissionSchema,
} from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import type { MeetingIdea } from '@/types'
import { AgendaApiError, submitTopic } from './api'
import { loadSavedName, saveName } from './deviceMemory'

interface TopicFormProps {
  meetingId: string
  isOpen: boolean
  /** Starts as a single "add a topic" row that opens the form. */
  collapsible?: boolean
  onSubmitted: (idea: MeetingIdea) => void
  /** Called whenever the parent edits a field. */
  onInputChange?: () => void
}

const CARD_CLASS = 'rounded-2xl border border-[#DDE5EA] bg-white p-2.5'
const FIELD_CLASS =
  'box-border w-full rounded-[10px] border-[1.5px] bg-white text-base text-[#10212B] placeholder:text-[15px] placeholder:text-[#7C8B95] focus:border-[#0D98BA] focus:outline-none focus:ring-2 focus:ring-[#0D98BA]/30'
const LABEL_CLASS = 'text-[13px] font-medium text-[#33444F]'
const ERROR_CLASS = 'text-[13px] text-[#B3261E]'

export function TopicForm({ meetingId, isOpen, collapsible = false, onSubmitted, onInputChange }: TopicFormProps) {
  const t = useTranslations('meetingAgenda')
  const locale = useLocale()

  // The form only mounts in the browser, after the topics have loaded, so
  // reading the saved name during the first render is safe.
  const [savedName, setSavedName] = useState(loadSavedName)
  const [name, setName] = useState(savedName)
  const [editingName, setEditingName] = useState(false)
  const [text, setText] = useState('')
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState<'error' | 'too_fast' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [expanded, setExpanded] = useState(!collapsible)

  const nameRef = useRef<HTMLInputElement>(null)
  const topicRef = useRef<HTMLTextAreaElement>(null)

  if (!isOpen) {
    return (
      <section className={cn(CARD_CLASS, 'flex flex-col gap-1 text-center')}>
        <p className="text-[15px] font-bold text-[#10212B]">{t('form.closedTitle')}</p>
        <p className="text-[13px] text-[#4A5B66]">{t('form.closedBody')}</p>
      </section>
    )
  }

  if (!expanded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={() => setExpanded(true)}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#C5D2DA] bg-white text-[15px] font-bold text-[#003153] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
        {t('form.addTopicRow')}
      </button>
    )
  }

  const usingSavedName = savedName !== '' && !editingName
  const nameValue = usingSavedName ? savedName : name
  const trimmedTopic = text.trim()
  const nameMissing = tried && nameValue.trim() === ''
  const topicError = !tried || trimmedTopic.length >= TOPIC_MIN_LENGTH
    ? null
    : trimmedTopic.length === 0
      ? t('form.errorTopicEmpty')
      : t('form.errorTopicShort')
  const charsLeft = TOPIC_MAX_LENGTH - text.length

  function edited() {
    setSent(false)
    setFailed(null)
    onInputChange?.()
  }

  async function submit() {
    if (submitting) return

    const parsed = topicSubmissionSchema.safeParse({
      submitter_name: nameValue,
      title: text,
      submission_locale: locale === 'ru' ? 'ru' : 'he',
    })
    if (!parsed.success) {
      setTried(true)
      setSent(false)
      if (nameValue.trim() === '') nameRef.current?.focus()
      else topicRef.current?.focus()
      return
    }

    const input = parsed.data
    setSubmitting(true)
    setFailed(null)
    try {
      const created = await submitTopic(meetingId, input)
      saveName(input.submitter_name)
      setSavedName(input.submitter_name)
      setName(input.submitter_name)
      setEditingName(false)
      setText('')
      setTried(false)
      setSent(true)
      onSubmitted({
        id: created.id,
        meeting_id: meetingId,
        title: input.title,
        submitter_name: input.submitter_name,
        is_anonymous: false,
        discussion_status: 'pending',
        likes_count: 0,
        liked_by_me: false,
        submission_locale: input.submission_locale,
        created_at: created.created_at,
        updated_at: created.created_at,
      })
    } catch (error) {
      setFailed(error instanceof AgendaApiError && error.status === 429 ? 'too_fast' : 'error')
    } finally {
      setSubmitting(false)
    }
  }

  function onFormSubmit(event: FormEvent) {
    event.preventDefault()
    void submit()
  }

  function onNameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    topicRef.current?.focus()
  }

  function onTopicKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void submit()
  }

  return (
    <form noValidate onSubmit={onFormSubmit} className={cn(CARD_CLASS, 'flex flex-col gap-2')}>
      {sent && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-[10px] bg-[#E3F4EA] px-3 py-2 text-sm font-medium leading-[1.4] text-[#0F5132]"
        >
          <Check aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.4} />
          {t('form.sent')}
        </p>
      )}

      {usingSavedName ? (
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-[10px] bg-[#F5F8FA] ps-3">
          <span className="min-w-0 truncate text-sm text-[#33444F]">
            {t('form.sendingAs', { name: savedName })}
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingName(true)
              setName(savedName)
              edited()
              requestAnimationFrame(() => nameRef.current?.focus())
            }}
            className="h-11 min-w-[56px] shrink-0 rounded-[10px] px-3 text-sm font-bold text-[#0A6F88]"
          >
            {t('form.changeName')}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <label htmlFor="name-input" className={LABEL_CLASS}>
            {t('form.nameLabel')}
          </label>
          <input
            ref={nameRef}
            id="name-input"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              edited()
            }}
            onKeyDown={onNameKeyDown}
            aria-invalid={nameMissing}
            aria-describedby={nameMissing ? 'name-error' : undefined}
            placeholder={t('form.namePlaceholder')}
            className={cn(FIELD_CLASS, 'h-11 px-3', nameMissing ? 'border-[#B3261E]' : 'border-[#C5D2DA]')}
          />
          {nameMissing && (
            <span id="name-error" role="alert" className={ERROR_CLASS}>
              {t('form.errorName')}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2.5">
          <label htmlFor="topic-input" className={LABEL_CLASS}>
            {t('form.topicLabel')}
          </label>
          {charsLeft <= COUNTER_THRESHOLD && (
            <span
              aria-live="polite"
              className={cn(
                'whitespace-nowrap text-[13px] font-medium',
                charsLeft <= 0 ? 'text-[#B3261E]' : 'text-[#6B4700]'
              )}
            >
              {charsLeft <= 0 ? t('form.charsLimit') : t('form.charsLeft', { count: charsLeft })}
            </span>
          )}
        </div>
        <textarea
          ref={topicRef}
          id="topic-input"
          rows={3}
          maxLength={TOPIC_MAX_LENGTH}
          enterKeyHint="send"
          value={text}
          onChange={(event) => {
            setText(event.target.value.slice(0, TOPIC_MAX_LENGTH))
            edited()
          }}
          onKeyDown={onTopicKeyDown}
          aria-invalid={topicError !== null}
          aria-describedby={topicError ? 'topic-error' : undefined}
          placeholder={t('form.topicPlaceholder')}
          className={cn(
            FIELD_CLASS,
            'h-[68px] resize-none px-3 py-2 leading-normal',
            topicError ? 'border-[#B3261E]' : 'border-[#C5D2DA]'
          )}
        />
        {topicError && (
          <span id="topic-error" role="alert" className={ERROR_CLASS}>
            {topicError}
          </span>
        )}
      </div>

      {failed && (
        <p role="alert" className={cn(ERROR_CLASS, 'text-center font-medium')}>
          {t(failed === 'too_fast' ? 'form.errorTooFast' : 'form.errorSubmit')}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex h-11 min-w-[160px] items-center justify-center gap-1.5 self-center rounded-[10px] bg-[#003153] px-8 text-[15px] font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA] disabled:opacity-70"
      >
        {submitting ? (
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
        ) : (
          <Send aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        )}
        {submitting ? t('form.submitting') : t('form.submit')}
      </button>
      <p className="text-center text-xs leading-[1.35] text-[#4A5B66]">{t('form.privacy')}</p>
    </form>
  )
}
