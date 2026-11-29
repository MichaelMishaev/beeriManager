'use client'

import { format, isThisYear, isToday } from 'date-fns'
import { he, ru } from 'date-fns/locale'
import { ThumbsUp } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import type { DiscussionStatus, MeetingIdea } from '@/types'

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
}

function formatWhen(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isToday(date)) return format(date, 'HH:mm')
  return format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy', { locale: locale === 'ru' ? ru : he })
}

const CARD_CLASS = 'flex flex-col rounded-[14px] bg-white'
const TITLE_CLASS = 'text-base font-medium leading-normal text-[#10212B] [overflow-wrap:anywhere]'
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
}: TopicCardProps) {
  const t = useTranslations('meetingAgenda')
  const locale = useLocale()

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
              className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#003153] text-[15px] font-bold text-white"
            >
              {rank}
            </span>
          )}
          <p className={cn(TITLE_CLASS, 'min-w-0 flex-1')}>{idea.title}</p>
        </div>

        <div className="flex items-center justify-between gap-2.5 px-1">
          <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#5E6E78]">
            {isMine && <span className={MINE_CLASS}>{t('list.mine')}</span>}
            {byline}
          </div>
          <span
            data-testid="like-chip"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-[#003153] bg-white px-3 text-[15px] font-bold text-[#003153]"
          >
            <ThumbsUp aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.2} />
            {countText}
          </span>
        </div>

        <div
          role="group"
          aria-label={t('admin.statusGroup')}
          className="mt-0.5 grid grid-cols-3 gap-1 rounded-[13px] bg-[#EEF2F5] p-1"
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
                  'flex h-12 min-w-0 items-center justify-center gap-[7px] rounded-[10px] text-[15.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]',
                  selected
                    ? cn('font-bold shadow-[0_1px_3px_rgba(0,49,83,0.22)]', STATUS_STYLES[option].chip)
                    : 'bg-transparent font-medium text-[#33444F]'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(STATUS_DOT_CLASS, selected ? STATUS_STYLES[option].chipDot : STATUS_STYLES[option].dot)}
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
      className={cn(CARD_CLASS, 'gap-2.5 px-4 py-3.5', borderClass)}
    >
      <p className={TITLE_CLASS}>{idea.title}</p>

      <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#5E6E78]">
        {isMine && <span className={MINE_CLASS}>{t('list.mine')}</span>}
        {byline}
      </div>

      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          data-testid="like-button"
          aria-pressed={pressed}
          aria-disabled={!likeEnabled}
          aria-label={likeLabel}
          onClick={() => {
            if (likeEnabled) onToggleLike(idea.id)
          }}
          className={cn(
            'inline-flex h-[46px] min-w-[64px] items-center justify-center gap-2 whitespace-nowrap rounded-full border-[1.5px] px-3.5 text-[15px] font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]',
            !likeEnabled
              ? 'cursor-default border-[#EEF2F5] bg-[#EEF2F5] text-[#5E6E78]'
              : pressed
                ? 'border-[#003153] bg-[#003153] text-white'
                : 'border-[#7C93A1] bg-white text-[#003153]'
          )}
        >
          <ThumbsUp aria-hidden="true" className="h-[19px] w-[19px] shrink-0" fill={pressed ? 'currentColor' : 'none'} />
          {likeEnabled && <span>{t('like.button')}</span>}
          <span data-testid="like-count" className="text-base">
            {idea.likes_count}
          </span>
        </button>

        <span
          className={cn(
            'ms-auto inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-bold',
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
