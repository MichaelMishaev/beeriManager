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
  rank?: number
  likeEnabled: boolean
  onToggleLike: (id: string) => void
  onStatusChange: (id: string, status: DiscussionStatus) => void
}

function formatWhen(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isToday(date)) return format(date, 'HH:mm')
  return format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy', { locale: locale === 'ru' ? ru : he })
}

export function TopicCard({ idea, mode, isMine, isFresh, likeEnabled, onToggleLike }: TopicCardProps) {
  const t = useTranslations('meetingAgenda')
  const locale = useLocale()

  const status = idea.discussion_status
  const pressed = likeEnabled && !!idea.liked_by_me
  const countText = t('like.count', { count: idea.likes_count })
  const likeLabel = !likeEnabled
    ? t('like.ariaClosed', { countText })
    : pressed
      ? t('like.ariaUnlike', { countText })
      : t('like.ariaLike', { countText })
  const byline = [idea.submitter_name, formatWhen(idea.created_at, locale)].filter(Boolean).join(' · ')

  return (
    <article
      data-testid="topic-card"
      data-idea-id={idea.id}
      className={cn(
        'flex flex-col gap-2.5 rounded-[14px] bg-white px-4 py-3.5',
        isFresh ? 'border-2 border-[#0D98BA]' : 'border border-[#DDE5EA]'
      )}
    >
      <p className="text-base font-medium leading-normal text-[#10212B] [overflow-wrap:anywhere]">{idea.title}</p>

      <div className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#5E6E78]">
        {isMine && (
          <span className="inline-flex h-[22px] shrink-0 items-center rounded-full border-[1.5px] border-[#0A6F88] px-2 text-[13px] font-bold text-[#0A6F88]">
            {t('list.mine')}
          </span>
        )}
        <span className="truncate">{byline}</span>
      </div>

      <div className="flex items-center justify-between gap-2.5">
        {mode === 'parent' && (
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
        )}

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
