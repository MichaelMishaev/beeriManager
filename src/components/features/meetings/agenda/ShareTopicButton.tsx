'use client'

import { Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { topicUrl } from '@/lib/meetings/agenda'

// Sends one topic on WhatsApp, with a link that opens the meeting page on it.
export function ShareTopicButton({ ideaId, title }: { ideaId: string; title: string }) {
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
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#65676B] transition-colors hover:bg-[#F0F2F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA] active:bg-[#E4E6EB]"
    >
      <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
    </button>
  )
}
