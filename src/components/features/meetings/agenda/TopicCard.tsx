'use client'

import { forwardRef, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CornerDownLeft } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import type { DiscussionStatus, MeetingIdea } from '@/types'
import { DUR, EASE_OUT } from './motion'
import { ReplyComposer } from './ReplyComposer'
import { ReplyThread, formatWhen } from './ReplyThread'
import { ShareTopicButton } from './ShareTopicButton'
import { Button } from './ui/Button'
import { Collapse } from './ui/Collapse'
import { Segmented } from './ui/Segmented'
import { STATUS_ORDER, STATUS_TONE, StatusChip, StatusDot } from './ui/StatusChip'
import { SURFACE } from './ui/styles'
import { AdminStat, VoteBox } from './ui/VoteBox'

interface TopicCardProps {
  idea: MeetingIdea
  mode: 'parent' | 'admin'
  isMine: boolean
  isFresh: boolean
  /** Admin only: the place in the list, shown as a badge. */
  rank?: number
  likeEnabled: boolean
  /** Why the like button is off; null when it is on, and in the admin view. */
  likeDisabledReason: 'decided' | 'meeting_closed' | null
  onToggleLike: (id: string) => void
  onStatusChange: (id: string, status: DiscussionStatus) => void
  /** Admin only: the public reply to this topic. */
  reply?: {
    composing: boolean
    nudge: boolean
    onOpen: () => void
    onClose: () => void
    /** Saves the text, or deletes the reply when null. Resolves to true on success. */
    onSave: (text: string | null) => Promise<boolean>
  }
}

// How long the ring around a new or linked topic stays before it fades.
const FRESH_RING_MS = 4000

const CARD_CLASS = cn(
  SURFACE,
  'relative grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-3 p-3.5 motion-safe:transition-shadow motion-safe:duration-300'
)
const BODY_CLASS = 'flex min-w-0 flex-col gap-1.5'
const TITLE_CLASS = 'text-base font-medium leading-[1.45] text-ag-ink [overflow-wrap:anywhere] [text-wrap:pretty]'
const META_CLASS = 'flex min-w-0 items-center gap-2 text-[13px] text-ag-ink-3'
// The reply slot opens by height. The negative margins take back the grid gap
// and give the clipped box room for the composer's focus ring; the inner
// padding puts both back, so the gap opens with the reply instead of jumping.
const REPLY_SLOT_CLASS = 'col-span-2 -mx-1 -mb-1 -mt-3'
const REPLY_INSET_CLASS = 'px-1 pb-1 pt-3'
const MINE_CLASS =
  'inline-flex h-[22px] shrink-0 items-center rounded-full bg-ag-teal-50 px-2 text-xs font-bold text-ag-teal-700'

// One topic in the list. Parents get a vote box; the admin gets the count, a
// status control and the reply tools instead. It takes a ref so the list's
// AnimatePresence can lift a leaving card out of the flow.
export const TopicCard = forwardRef<HTMLElement, TopicCardProps>(function TopicCard(
  { idea, mode, isMine, isFresh, rank, likeEnabled, likeDisabledReason, onToggleLike, onStatusChange, reply },
  ref
) {
  const t = useTranslations('meetingAgenda')
  const locale = useLocale()
  const [ringOn, setRingOn] = useState(isFresh)

  useEffect(() => {
    setRingOn(isFresh)
    if (!isFresh) return undefined
    const timer = setTimeout(() => setRingOn(false), FRESH_RING_MS)
    return () => clearTimeout(timer)
  }, [isFresh])

  const status = idea.discussion_status
  const hasReply = !!idea.response_text

  // Each part is a <bdi> so a Hebrew name next to a Russian date (or the reverse) keeps its own direction.
  const byline = (
    <span className="truncate">
      {idea.submitter_name && (
        <>
          <bdi>{idea.submitter_name}</bdi>
          {' · '}
        </>
      )}
      <bdi>{formatWhen(idea.created_at, locale)}</bdi>
    </span>
  )
  const title = (
    <p data-testid="topic-title" className={TITLE_CLASS}>
      {idea.title}
    </p>
  )
  const mine = isMine && <span className={MINE_CLASS}>{t('list.mine')}</span>

  let content
  if (mode === 'admin') {
    // The admin reads how many parents care and sets the status; the admin cannot like.
    content = (
      <>
        <AdminStat count={idea.likes_count} rank={rank} />

        <div className={BODY_CLASS}>
          {title}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ag-ink-3">
            <div className="flex min-w-0 items-center gap-2">
              {mine}
              {byline}
            </div>
            <div className="-my-1.5 ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end">
              {reply && !reply.composing && !hasReply && (
                <Button variant="link" size="sm" data-reply-trigger="" onClick={reply.onOpen}>
                  <CornerDownLeft
                    aria-hidden="true"
                    className="h-[15px] w-[15px] shrink-0 rtl:-scale-x-100"
                    strokeWidth={2.4}
                  />
                  {t('reply.replyButton')}
                </Button>
              )}
              <ShareTopicButton ideaId={idea.id} title={idea.title} />
            </div>
          </div>
        </div>

        {/* Above the reply, so opening the composer never moves it. */}
        <div className="col-span-2">
          <Segmented
            groupId={`status-${idea.id}`}
            label={t('admin.statusGroup')}
            options={STATUS_ORDER}
            value={status}
            onChange={(next) => onStatusChange(idea.id, next)}
            thumbClassName={(option) => STATUS_TONE[option].thumb}
            optionClassName={(option, selected) =>
              selected ? cn('font-bold', STATUS_TONE[option].thumbText) : 'font-medium text-ag-ink-2'
            }
            renderOption={(option, selected) => (
              <>
                <StatusDot status={option} onDark={selected && option === 'decided'} />
                <span className="truncate">{t(`status.${option}`)}</span>
              </>
            )}
          />
        </div>

        <Collapse open={!!reply?.composing} className={REPLY_SLOT_CLASS}>
          <div className={REPLY_INSET_CLASS}>
            {reply && (
              <ReplyComposer
                initialText={idea.response_text ?? ''}
                nudge={reply.nudge}
                onSend={async (text) => {
                  const saved = await reply.onSave(text)
                  if (saved) reply.onClose()
                  return saved
                }}
                onCancel={reply.onClose}
              />
            )}
          </div>
        </Collapse>
        <Collapse open={!reply?.composing && hasReply} className={REPLY_SLOT_CLASS}>
          <div className={REPLY_INSET_CLASS}>
            <ReplyThread
              text={idea.response_text ?? ''}
              respondedAt={idea.responded_at ?? null}
              actions={
                reply && {
                  onEdit: reply.onOpen,
                  onDelete: async () => {
                    await reply.onSave(null)
                  },
                }
              }
            />
          </div>
        </Collapse>
      </>
    )
  } else {
    const pressed = likeEnabled && !!idea.liked_by_me
    const countText = t('like.count', { count: idea.likes_count })
    const likeLabel = !likeEnabled
      ? t(likeDisabledReason === 'meeting_closed' ? 'like.ariaListClosed' : 'like.ariaClosed', { countText })
      : pressed
        ? t('like.ariaUnlike', { countText })
        : t('like.ariaLike', { countText })

    content = (
      <>
        <VoteBox
          count={idea.likes_count}
          pressed={pressed}
          enabled={likeEnabled}
          ariaLabel={likeLabel}
          caption={t(likeEnabled ? 'like.button' : 'like.readonlyCaption')}
          onToggle={() => onToggleLike(idea.id)}
        />

        <div className={BODY_CLASS}>
          <div className="flex min-h-7 items-center justify-between gap-2">
            <StatusChip status={status} />
            <ShareTopicButton ideaId={idea.id} title={idea.title} className="-my-2 -me-2" />
          </div>
          {title}
          <div className={META_CLASS}>
            {mine}
            {byline}
          </div>
        </div>

        <Collapse open={hasReply} className={REPLY_SLOT_CLASS}>
          <div className={REPLY_INSET_CLASS}>
            <ReplyThread text={idea.response_text ?? ''} respondedAt={idea.responded_at ?? null} />
          </div>
        </Collapse>
      </>
    )
  }

  return (
    <motion.article
      ref={ref}
      layout="position"
      transition={{ duration: DUR.slow, ease: EASE_OUT, layout: { duration: DUR.list, ease: EASE_OUT } }}
      initial={{ opacity: 0, y: -10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: DUR.base, ease: EASE_OUT } }}
      data-testid="topic-card"
      data-idea-id={idea.id}
      data-fresh={isFresh ? 'true' : undefined}
      className={cn(CARD_CLASS, ringOn && 'shadow-ag-2 ring-2 ring-ag-teal')}
    >
      {content}
    </motion.article>
  )
})
