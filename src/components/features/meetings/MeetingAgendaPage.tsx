'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, PencilLine, RefreshCw, Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { JUMP_SCROLL_PX, canLike, isMeetingOpen } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { SortToggle } from './agenda/SortToggle'
import { STATUS_DOT_CLASS, STATUS_ORDER, STATUS_STYLES, TopicCard } from './agenda/TopicCard'
import { TopicForm } from './agenda/TopicForm'
import { useAgenda } from './agenda/useAgenda'

interface Props {
  meetingId: string
  isAdmin: boolean
}

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]'

// The public meeting topics page. This layout hides <header>, <nav> and
// <footer> elements, so the top bar is a <div role="banner">.
export function MeetingAgendaPage({ meetingId }: Props) {
  const t = useTranslations('meetingAgenda')
  const agenda = useAgenda(meetingId, 'new')
  const { meeting, ideas } = agenda
  const [showJump, setShowJump] = useState(false)

  useEffect(() => {
    const onScroll = () => setShowJump(window.scrollY > JUMP_SCROLL_PX)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const share = useCallback(() => {
    const text = encodeURIComponent(`${t('share.text')}\n${window.location.href}`)
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
  }, [t])

  const jumpToForm = useCallback(() => {
    document.getElementById('topic-input')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // Status changes belong to the admin view.
  const ignoreStatusChange = useCallback(() => undefined, [])

  if (!meeting) {
    const loading = agenda.loadState === 'loading'
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F5F8FA] px-6 text-center">
        {loading && <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-[#0D98BA]" />}
        <p role={loading ? 'status' : 'alert'} className="text-base text-[#4A5B66]">
          {loading
            ? t('list.loading')
            : agenda.loadState === 'not_found'
              ? t('list.notFound')
              : t('list.loadError')}
        </p>
      </div>
    )
  }

  const open = isMeetingOpen(meeting)

  return (
    <div className="min-h-screen bg-[#F5F8FA] text-[#10212B]">
      <div role="banner" className="bg-[#003153] text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-col gap-px">
            <span className="text-[13px] leading-[1.3] text-[#B9D9E6]">{t('header.committee')}</span>
            <h1 className="text-[19px] font-semibold leading-[1.3] [overflow-wrap:anywhere]">{meeting.title}</h1>
          </div>
          <button
            type="button"
            aria-label={t('header.share')}
            onClick={share}
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/35',
              FOCUS_RING
            )}
          >
            <Share2 aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-xl">
        <div className="m-3">
          <TopicForm
            meetingId={meetingId}
            isOpen={open}
            onSubmitted={agenda.addSubmitted}
            onInputChange={agenda.clearFresh}
          />
        </div>

        <section className="flex flex-col gap-2.5 px-3 pb-24 pt-1">
          <div className="flex items-center justify-between gap-2.5 px-1">
            <h2 className="text-[17px] font-semibold text-[#10212B]">{t('list.title', { count: ideas.length })}</h2>
            <span className="flex items-center gap-[5px] text-[13px] text-[#4A5B66]">
              <RefreshCw aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={2.2} />
              {t('list.autoRefresh')}
            </span>
          </div>

          <SortToggle value={agenda.sort} onChange={agenda.setSort} />

          <p className="px-1 text-sm leading-normal text-[#33444F]">{t('list.likeHint')}</p>
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 text-[13px] leading-normal text-[#4A5B66]">
            {STATUS_ORDER.map((status) => (
              <span key={status} className="inline-flex items-center gap-[5px] whitespace-nowrap">
                <span aria-hidden="true" className={cn(STATUS_DOT_CLASS, STATUS_STYLES[status].dot)} />
                <strong className="font-bold text-[#33444F]">{t(`status.${status}`)}</strong>
                {' · '}
                {t(`statusMeaning.${status}`)}
              </span>
            ))}
          </p>

          {ideas.length === 0 ? (
            <p className="px-4 py-10 text-center text-[15px] leading-normal text-[#4A5B66]">{t('list.empty')}</p>
          ) : (
            ideas.map((idea) => (
              <TopicCard
                key={idea.id}
                idea={idea}
                mode="parent"
                isMine={agenda.myIds.has(idea.id)}
                isFresh={idea.id === agenda.freshId}
                likeEnabled={canLike(idea, meeting)}
                onToggleLike={agenda.toggleLike}
                onStatusChange={ignoreStatusChange}
              />
            ))
          )}
        </section>
      </div>

      {open && showJump && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center">
          <button
            type="button"
            onClick={jumpToForm}
            className={cn(
              'pointer-events-auto flex h-[52px] items-center gap-2 rounded-full bg-[#003153] px-[22px] text-base font-bold text-white shadow-[0_6px_18px_rgba(0,49,83,0.32)]',
              FOCUS_RING
            )}
          >
            <PencilLine aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />
            {t('list.writeTopic')}
          </button>
        </div>
      )}
    </div>
  )
}
