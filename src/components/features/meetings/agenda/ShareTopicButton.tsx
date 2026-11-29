'use client'

import { Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { topicUrl } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { FOCUS_RING } from './ui/styles'

interface ShareTopicButtonProps {
  ideaId: string
  title: string
  className?: string
}

// Sends one topic on WhatsApp, with a link that opens the meeting page on it.
export function ShareTopicButton({ ideaId, title, className }: ShareTopicButtonProps) {
  const t = useTranslations('meetingAgenda')

  function share() {
    const text = `${t('share.topicText', { title })}\n${topicUrl(window.location.href, ideaId)}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <button
      type="button"
      data-testid="share-topic"
      aria-label={t('share.topicAria', { title })}
      onClick={share}
      className={cn(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ag-sm text-ag-ink-3 transition-[background-color,transform] duration-150 hover:bg-ag-sunken active:scale-[.93] active:bg-ag-sunken',
        FOCUS_RING,
        className
      )}
    >
      <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
    </button>
  )
}
