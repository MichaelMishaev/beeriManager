'use client'

import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { motion } from 'framer-motion'
import { Loader2, Lock, PencilLine, Send, X } from 'lucide-react'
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
import { DUR, EASE_OUT } from './motion'
import { Button } from './ui/Button'
import { Collapse } from './ui/Collapse'
import { SCROLL_CLEAR, SURFACE } from './ui/styles'

interface TopicFormProps {
  meetingId: string
  isOpen: boolean
  variant: 'parent' | 'admin'
  onSubmitted: (idea: MeetingIdea) => void
  /** Called whenever the parent edits a field. */
  onInputChange?: () => void
}

const FIELD_CLASS =
  'box-border w-full rounded-ag-md border-[1.5px] bg-ag-surface text-base text-ag-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ag-ink-3 focus:border-ag-teal focus:outline-none focus:ring-4 focus:ring-ag-teal/[.16]'
const ERROR_CLASS = 'text-[13px] text-ag-danger motion-safe:animate-ag-shake'

// The composer: one line until the topic field is focused, then the whole form.
// The textarea keeps its place in the tree in both states, so focus (and the
// phone keyboard) survives opening.
export function TopicForm({ meetingId, isOpen, variant, onSubmitted, onInputChange }: TopicFormProps) {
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
  const [expanded, setExpanded] = useState(false)

  const nameRef = useRef<HTMLInputElement>(null)
  const topicRef = useRef<HTMLTextAreaElement>(null)

  // Grows with the text; `rows` is the floor. Collapsed it is always one line,
  // whatever draft it holds.
  useLayoutEffect(() => {
    const field = topicRef.current
    if (!field) return
    field.style.height = ''
    if (!expanded) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
  }, [text, expanded])

  if (!isOpen) {
    return (
      <section className={cn(SURFACE, 'flex items-center gap-3 p-3.5')}>
        <span
          aria-hidden="true"
          className="grid size-[42px] shrink-0 place-items-center rounded-full bg-ag-sunken text-ag-navy"
        >
          <Lock className="size-5" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ag-ink">{t('form.closedTitle')}</p>
          <p className="text-[13px] text-ag-ink-3">{t('form.closedBody')}</p>
        </div>
      </section>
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
  const showCounter = charsLeft <= COUNTER_THRESHOLD

  function edited() {
    setSent(false)
    setFailed(null)
    onInputChange?.()
  }

  // Folds the composer back to one line. Only ✕ and Escape do this, never
  // losing focus: a fold moves every card below it, and a tap that was on its
  // way to one of them would miss. What was typed stays in the field.
  function close() {
    setTried(false)
    setSent(false)
    setFailed(null)
    setExpanded(false)
    topicRef.current?.blur()
  }

  // Escape folds an empty composer; with a draft it does nothing.
  function onFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== 'Escape' || !expanded || text !== '') return
    event.preventDefault()
    close()
  }

  // Collapsed, the whole row opens the composer: its padding and the pen badge
  // too, not only the one line of the field.
  function onFormClick(event: MouseEvent<HTMLFormElement>) {
    if (expanded) return
    if (event.target instanceof Element && event.target.closest('button')) return
    topicRef.current?.focus()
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
    <form
      noValidate
      onSubmit={onFormSubmit}
      onKeyDown={onFormKeyDown}
      onClick={onFormClick}
      className={cn(
        SURFACE,
        'flex flex-col px-3.5 transition-shadow duration-200',
        expanded ? 'py-3.5 shadow-ag-2' : 'cursor-text py-3'
      )}
    >
      {/* The collapses clip what they hold; the margins leave room for focus rings. */}
      <Collapse open={expanded} className="-mx-1.5 -mt-1.5">
        <div className="flex flex-col gap-2.5 px-1.5 pb-2.5 pt-1.5">
          {sent && (
            <motion.p
              role="status"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DUR.slow, ease: EASE_OUT }}
              className="flex items-center gap-2 rounded-ag-md bg-ag-success-50 px-3 py-2.5 text-sm font-medium leading-[1.4] text-ag-success"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-[18px] shrink-0"
              >
                <motion.path
                  d="M20 6 9 17l-5-5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: DUR.slow, delay: 0.1, ease: EASE_OUT }}
                />
              </svg>
              {t('form.sent')}
            </motion.p>
          )}
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15px] font-semibold text-ag-ink">{t('form.newTopicTitle')}</p>
            <Button
              variant="quiet"
              size="sm"
              aria-label={t('form.close')}
              onClick={close}
              className="-my-2 -me-2 w-11 rounded-full px-0"
            >
              <X aria-hidden="true" className="size-[18px]" />
            </Button>
          </div>
        </div>
      </Collapse>

      <div className="flex items-center gap-3">
        {!expanded && (
          <span
            aria-hidden="true"
            className="grid size-[34px] shrink-0 place-items-center rounded-full bg-ag-teal-50 text-ag-teal-600"
          >
            <PencilLine className="size-4" strokeWidth={2.2} />
          </span>
        )}
        <label htmlFor="topic-input" className="sr-only">
          {t('form.topicLabel')}
        </label>
        <textarea
          ref={topicRef}
          id="topic-input"
          rows={expanded ? 3 : 1}
          maxLength={TOPIC_MAX_LENGTH}
          enterKeyHint="send"
          value={text}
          onFocus={() => setExpanded(true)}
          onChange={(event) => {
            setText(event.target.value.slice(0, TOPIC_MAX_LENGTH))
            edited()
          }}
          onKeyDown={onTopicKeyDown}
          aria-invalid={topicError !== null}
          aria-describedby={topicError ? 'topic-error' : undefined}
          placeholder={
            expanded ? t('form.topicPlaceholder') : t(variant === 'admin' ? 'form.addTopicRow' : 'form.topicLabel')
          }
          className={cn(
            SCROLL_CLEAR,
            'min-w-0 flex-1 resize-none leading-normal',
            expanded
              ? cn(FIELD_CLASS, 'px-3 py-2.5', topicError ? 'border-ag-danger' : 'border-ag-line-strong')
              : 'cursor-text overflow-hidden whitespace-nowrap border-0 bg-transparent p-0 text-base text-ag-ink placeholder:text-ag-ink-3 focus:outline-none focus:ring-0'
          )}
        />
      </div>

      {expanded && (topicError || showCounter) && (
        <div className="mt-1 flex items-baseline justify-between gap-2.5">
          {topicError ? (
            <span id="topic-error" role="alert" className={ERROR_CLASS}>
              {topicError}
            </span>
          ) : (
            <span />
          )}
          {showCounter && (
            <span
              aria-live="polite"
              className={cn(
                'whitespace-nowrap text-[13px] font-medium',
                charsLeft <= 0 ? 'text-ag-danger' : 'text-ag-sun-700'
              )}
            >
              {charsLeft <= 0 ? t('form.charsLimit') : t('form.charsLeft', { count: charsLeft })}
            </span>
          )}
        </div>
      )}

      <Collapse open={expanded} className="-mx-1.5 -mb-1.5">
        <div className="flex flex-col gap-2.5 px-1.5 pb-1.5 pt-2.5">
          {usingSavedName ? (
            <div className="flex min-h-11 items-center justify-between gap-2 rounded-ag-md bg-ag-sunken ps-3">
              <span className="min-w-0 truncate text-sm text-ag-ink-2">
                {t('form.sendingAs', { name: savedName })}
              </span>
              <Button
                variant="link"
                size="sm"
                onClick={() => {
                  setEditingName(true)
                  setName(savedName)
                  edited()
                  requestAnimationFrame(() => nameRef.current?.focus())
                }}
                // On the sunken row teal-600 is about 4.1:1; teal-700 passes AA.
                className="min-w-[56px] px-3 text-ag-teal-700"
              >
                {t('form.changeName')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <label htmlFor="name-input" className="text-[13px] font-medium text-ag-ink-2">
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
                className={cn(
                  FIELD_CLASS,
                  SCROLL_CLEAR,
                  'h-[46px] px-3',
                  nameMissing ? 'border-ag-danger' : 'border-ag-line-strong'
                )}
              />
              {nameMissing && (
                <span id="name-error" role="alert" className={ERROR_CLASS}>
                  {t('form.errorName')}
                </span>
              )}
            </div>
          )}

          {failed && (
            <p role="alert" className={cn(ERROR_CLASS, 'text-center font-medium')}>
              {t(failed === 'too_fast' ? 'form.errorTooFast' : 'form.errorSubmit')}
            </p>
          )}

          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? (
              <Loader2 aria-hidden="true" className="size-[17px] animate-spin" />
            ) : (
              <Send aria-hidden="true" className="size-[17px] rtl:-scale-x-100" />
            )}
            {submitting ? t('form.submitting') : t('form.submit')}
          </Button>
          <p className="text-center text-xs leading-[1.35] text-ag-ink-3">{t('form.privacy')}</p>
        </div>
      </Collapse>
    </form>
  )
}
