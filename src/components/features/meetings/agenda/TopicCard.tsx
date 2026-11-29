'use client'

import { CornerDownLeft, ThumbsUp } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { DiscussionStatus, MeetingIdea } from '@/types'
import { ReplyComposer } from './ReplyComposer'
import { ReplyThread, formatWhen } from './ReplyThread'
import { ShareTopicButton } from './ShareTopicButton'

export const STATUS_ORDER: readonly DiscussionStatus[] = ['pending', 'discussed', 'decided']

// chip: the status pill on a card. chipDot: the dot inside that pill.
// dot: the same status on a light background (the legend).
export const STATUS_STYLES: Record<DiscussionStatus, { chip: string; chipDot: string; dot: string }> = {
  pending: {
    chip: 'bg-[#FFF1C7] text-[#6B4700]',
    chipDot: 'border-[#8A5A00] bg-transparent',
    dot: 'border-[#B77900] bg-transparent',
  },
  discussed: {
    chip: 'bg-[#DDF1F7] text-[#064E61]',
    chipDot: 'border-[#0D98BA] bg-[#0D98BA]',
    dot: 'border-[#0D98BA] bg-[#0D98BA]',
  },
  decided: {
    chip: 'bg-[#003153] text-white',
    chipDot: 'border-[#87CEEB] bg-[#87CEEB]',
    dot: 'border-[#003153] bg-[#003153]',
  },
}

export const STATUS_DOT_CLASS = 'box-border h-2 w-2 shrink-0 rounded-full border-2'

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

const CARD_CLASS = 'flex flex-col rounded-[14px] bg-white'
const TITLE_CLASS = 'text-[15px] font-medium leading-normal text-[#10212B] [overflow-wrap:anywhere]'
const MINE_CLASS =
  'inline-flex h-[22px] shrink-0 items-center rounded-full border-[1.5px] border-[#0A6F88] px-2 text-[13px] font-bold text-[#0A6F88]'

export function TopicCard({
  idea,
  mode,
  isMine,
  isFresh,
  rank,
  likeEnabled,
  likeDisabledReason,
  onToggleLike,
  onStatusChange,
  reply,
}: TopicCardProps) {
  const t = useTranslations('meetingAgenda')
  const locale = useLocale()
  const [thumbPop, setThumbPop] = useState(false)

  const status = idea.discussion_status
  const pressed = likeEnabled && !!idea.liked_by_me
  const countText = t('like.count', { count: idea.likes_count })
  const likeLabel = !likeEnabled
    ? t(likeDisabledReason === 'meeting_closed' ? 'like.ariaListClosed' : 'like.ariaClosed', { countText })
    : pressed
      ? t('like.ariaUnlike', { countText })
      : t('like.ariaLike', { countText })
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

  const hasReply = !!idea.response_text
  const borderClass = isFresh ? 'border-2 border-[#0D98BA]' : 'border border-[#DDE5EA]'

  // The admin reads how many parents care and sets the status; the admin cannot like.
  if (mode === 'admin') {
    return (
      <article
        data-testid="topic-card"
        data-idea-id={idea.id}
        className={cn(CARD_CLASS, 'gap-2 px-3 pb-3 pt-3.5', borderClass)}
      >
        <div className="flex items-start gap-2.5 px-1">
          {rank !== undefined && (
            <span
              data-testid="rank-badge"
              aria-label={t('admin.rank', { rank })}
              className="-mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#003153] text-[13px] font-bold text-white"
            >
              {rank}
            </span>
          )}
          <p className={cn(TITLE_CLASS, 'min-w-0 flex-1')}>{idea.title}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 px-1">
          <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#5E6E78]">
            {isMine && <span className={MINE_CLASS}>{t('list.mine')}</span>}
            {byline}
          </div>
          <div className="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1">
            {reply && !reply.composing && !hasReply && (
              <button
                type="button"
                onClick={reply.onOpen}
                className="-my-2 inline-flex h-11 min-w-11 items-center justify-center gap-[5px] rounded-[10px] px-2.5 text-sm font-bold text-[#0A6F88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]"
              >
                <CornerDownLeft
                  aria-hidden="true"
                  className="h-[15px] w-[15px] shrink-0 rtl:-scale-x-100"
                  strokeWidth={2.4}
                />
                {t('reply.replyButton')}
              </button>
            )}
            <span
              data-testid="like-chip"
              className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-[#003153] bg-white px-3 text-[13px] font-bold text-[#003153]"
            >
              <ThumbsUp aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              {countText}
            </span>
            <span className="-my-2 inline-flex">
              <ShareTopicButton ideaId={idea.id} title={idea.title} />
            </span>
          </div>
        </div>

        {reply?.composing ? (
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
        ) : (
          hasReply && (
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
          )
        )}

        <div
          role="group"
          aria-label={t('admin.statusGroup')}
          className="mt-0.5 grid grid-cols-3 gap-1 rounded-[13px] bg-[#EEF2F5] p-0.5"
        >
          {STATUS_ORDER.map((option) => {
            const selected = option === status
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  if (!selected) onStatusChange(idea.id, option)
                }}
                className={cn(
                  'flex h-11 min-w-0 items-center justify-center gap-[7px] rounded-[10px] text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]',
                  selected
                    ? cn('font-bold shadow-[0_1px_3px_rgba(0,49,83,0.22)]', STATUS_STYLES[option].chip)
                    : 'bg-transparent font-medium text-[#33444F]'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    STATUS_DOT_CLASS,
                    selected ? STATUS_STYLES[option].chipDot : STATUS_STYLES[option].dot
                  )}
                />
                <span className="truncate">{t(`status.${option}`)}</span>
              </button>
            )
          })}
        </div>
      </article>
    )
  }

  return (
    <article
      data-testid="topic-card"
      data-idea-id={idea.id}
      className={cn(CARD_CLASS, 'gap-2 px-3 py-3', borderClass)}
    >
      <p className={TITLE_CLASS}>{idea.title}</p>

      <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#5E6E78]">
        {isMine && <span className={MINE_CLASS}>{t('list.mine')}</span>}
        {byline}
      </div>

      {hasReply && <ReplyThread text={idea.response_text ?? ''} respondedAt={idea.responded_at ?? null} />}

      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          data-testid="like-button"
          aria-pressed={pressed}
          aria-disabled={!likeEnabled}
          aria-label={likeLabel}
          onClick={() => {
            if (!likeEnabled) return
            if (!pressed) setThumbPop(true)
            onToggleLike(idea.id)
          }}
          className={cn(
            'inline-flex h-11 min-w-11 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-semibold leading-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]',
            !likeEnabled
              ? 'cursor-default text-[#65676B]'
              : pressed
                ? 'text-[#0866FF] hover:bg-[#E7F3FF] active:bg-[#D8EBFF]'
                : 'text-[#65676B] hover:bg-[#F0F2F5] active:bg-[#E4E6EB]'
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'inline-flex origin-bottom',
              thumbPop && 'motion-safe:animate-[fb-like-pop_420ms_cubic-bezier(0.17,0.89,0.32,1.28)]'
            )}
            onAnimationEnd={() => setThumbPop(false)}
          >
            <ThumbsUp
              className="h-5 w-5 shrink-0"
              fill={pressed ? 'currentColor' : 'none'}
              strokeWidth={pressed ? 2.25 : 1.75}
            />
          </span>
          {likeEnabled && <span>{t('like.button')}</span>}
          <span data-testid="like-count" className="text-sm font-semibold tabular-nums">
            {idea.likes_count}
          </span>
        </button>

        <ShareTopicButton ideaId={idea.id} title={idea.title} />

        <span
          className={cn(
            'ms-auto inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-bold',
            STATUS_STYLES[status].chip
          )}
        >
          <span aria-hidden="true" className={cn(STATUS_DOT_CLASS, STATUS_STYLES[status].chipDot)} />
          {t(`status.${status}`)}
        </span>
      </div>
    </article>
  )
}
