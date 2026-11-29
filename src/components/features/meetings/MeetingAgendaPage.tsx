'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Lock, PencilLine, RefreshCw, Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { JUMP_SCROLL_PX, canLike, isMeetingOpen, meetingUrl } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { AdminShareBar, FilterTiles, UndoBar } from './agenda/AdminControls'
import { MeetingDate } from './agenda/MeetingDate'
import { SortToggle } from './agenda/SortToggle'
import { STATUS_DOT_CLASS, STATUS_ORDER, STATUS_STYLES, TopicCard } from './agenda/TopicCard'
import { TopicForm } from './agenda/TopicForm'
import { useAdminControls } from './agenda/useAdminControls'
import { useAgenda } from './agenda/useAgenda'
import { useLinkedTopic } from './agenda/useLinkedTopic'

interface Props {
  meetingId: string
  isAdmin: boolean
}

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]'

// The public meeting topics page. This layout hides <header>, <nav> and
// <footer> elements, so the top bar is a <div role="banner">.
//
// A signed-in admin gets the same page with different controls: status filter
// tiles, ranked cards with status buttons instead of a like button, an undo
// bar, and a share bar pinned to the bottom.
export function MeetingAgendaPage({ meetingId, isAdmin }: Props) {
  const t = useTranslations('meetingAgenda')
  const agenda = useAgenda(meetingId, isAdmin ? 'top' : 'new')
  const { meeting, ideas } = agenda
  const admin = useAdminControls(ideas, agenda.changeStatus)
  const [showJump, setShowJump] = useState(false)
  const linkedId = useLinkedTopic(ideas)

  useEffect(() => {
    const onScroll = () => setShowJump(window.scrollY > JUMP_SCROLL_PX)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const share = useCallback(() => {
    const text = encodeURIComponent(`${t('share.text')}\n${meetingUrl(window.location.href)}`)
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
  }, [t])

  const jumpToForm = useCallback(() => {
    document.getElementById('topic-input')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // Status changes belong to the admin view, likes to the parent view.
  const ignore = useCallback(() => undefined, [])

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

  if (isAdmin) {
    const ranked = agenda.sort === 'top'
    return (
      <div className="min-h-screen bg-[#F5F8FA] text-[#10212B]">
        <div role="banner" className="bg-[#003153] text-white">
          <div className="mx-auto flex min-h-[44px] max-w-xl flex-col justify-center gap-px px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[13px] leading-[1.3] text-[#FFD27A]">
              <Lock aria-hidden="true" className="h-[13px] w-[13px] shrink-0" />
              {t('header.adminBadge')}
            </span>
            <h1 className="text-[17px] font-semibold leading-[1.3] [overflow-wrap:anywhere]">{meeting.title}</h1>
            <MeetingDate value={meeting.meeting_date} />
          </div>
        </div>

        <div className="sticky top-0 z-30 border-b border-[#DDE5EA] bg-[#F5F8FA]">
          <div className="mx-auto max-w-xl">
            <FilterTiles ideas={ideas} value={admin.filter} onChange={admin.setFilter} />
          </div>
        </div>

        <section className="mx-auto flex max-w-xl flex-col gap-2.5 px-3 pb-40 pt-3">
          <SortToggle value={agenda.sort} onChange={agenda.setSort} />

          <TopicForm
            meetingId={meetingId}
            isOpen={open}
            collapsible
            onSubmitted={agenda.addSubmitted}
            onInputChange={agenda.clearFresh}
          />

          {admin.visibleIdeas.length === 0 ? (
            <p className="px-4 py-10 text-center text-[15px] leading-normal text-[#4A5B66]">
              {t(ideas.length === 0 ? 'list.empty' : 'list.emptyFilter')}
            </p>
          ) : (
            admin.visibleIdeas.map((idea, index) => (
              <TopicCard
                key={idea.id}
                idea={idea}
                mode="admin"
                isMine={agenda.myIds.has(idea.id)}
                isFresh={idea.id === agenda.freshId || idea.id === linkedId}
                rank={ranked ? index + 1 : undefined}
                likeEnabled={false}
                likeDisabledReason={null}
                onToggleLike={ignore}
                onStatusChange={admin.changeStatus}
                reply={{
                  composing: admin.replyingId === idea.id,
                  nudge: admin.replyNudge,
                  onOpen: () => admin.openReply(idea.id),
                  onClose: () => admin.closeReply(idea.id),
                  onSave: (text) => agenda.saveReply(idea.id, text),
                }}
              />
            ))
          )}
        </section>

        <div className="fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto max-w-xl">
            {admin.undoStatus && (
              <div className="px-3 pb-3">
                <UndoBar statusLabel={t(`status.${admin.undoStatus}`)} onUndo={admin.undo} />
              </div>
            )}
            <div className="border-t border-[#DDE5EA] bg-white px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2">
              <AdminShareBar url={meetingUrl(window.location.href)} shareText={t('share.text')} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F5F8FA] text-[#10212B]">
      <div role="banner" className="bg-[#003153] text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 flex-col gap-px">
            <span className="text-[13px] leading-[1.3] text-[#B9D9E6]">{t('header.committee')}</span>
            <h1 className="text-[17px] font-semibold leading-[1.3] [overflow-wrap:anywhere]">{meeting.title}</h1>
            <MeetingDate value={meeting.meeting_date} />
          </div>
          <button
            type="button"
            aria-label={t('header.share')}
            onClick={share}
            className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', FOCUS_RING)}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/35">
              <Share2 aria-hidden="true" className="h-4 w-4" />
            </span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-xl">
        <div className="m-2.5">
          <TopicForm
            meetingId={meetingId}
            isOpen={open}
            onSubmitted={agenda.addSubmitted}
            onInputChange={agenda.clearFresh}
          />
        </div>

        <section className="flex flex-col gap-2.5 px-3 pb-24 pt-1">
          <div className="flex items-center justify-between gap-2.5 px-1">
            <h2 className="text-[15px] font-semibold text-[#10212B]">{t('list.title', { count: ideas.length })}</h2>
            <span className="flex items-center gap-[5px] text-[13px] text-[#4A5B66]">
              <RefreshCw aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={2.2} />
              {t('list.autoRefresh')}
            </span>
          </div>

          <SortToggle value={agenda.sort} onChange={agenda.setSort} />

          {open && <p className="px-1 text-[13px] leading-normal text-[#33444F]">{t('list.likeHint')}</p>}
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 text-xs leading-normal text-[#4A5B66]">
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
                isFresh={idea.id === agenda.freshId || idea.id === linkedId}
                likeEnabled={canLike(idea, meeting)}
                likeDisabledReason={
                  idea.discussion_status === 'decided' ? 'decided' : open ? null : 'meeting_closed'
                }
                onToggleLike={agenda.toggleLike}
                onStatusChange={ignore}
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
              'pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-[#003153] px-4 text-sm font-bold text-white shadow-[0_6px_18px_rgba(0,49,83,0.32)]',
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
