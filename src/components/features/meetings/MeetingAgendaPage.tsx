'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion } from 'framer-motion'
import { PencilLine } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { JUMP_SCROLL_PX, canLike, isMeetingOpen, meetingUrl } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import type { DiscussionStatus, MeetingIdea } from '@/types'
import { AdminShareBar, UndoBar } from './agenda/AdminControls'
import { AgendaHeader } from './agenda/AgendaHeader'
import { AgendaMessage, AgendaSkeleton } from './agenda/AgendaStates'
import { AgendaToolbar } from './agenda/AgendaToolbar'
import { DUR, EASE_OUT, SPRING } from './agenda/motion'
import { TopicCard } from './agenda/TopicCard'
import { TopicForm } from './agenda/TopicForm'
import { FOCUS_RING } from './agenda/ui/styles'
import { useAdminControls } from './agenda/useAdminControls'
import { useAgenda } from './agenda/useAgenda'
import { useLinkedTopic } from './agenda/useLinkedTopic'
import { useStatusFilter } from './agenda/useStatusFilter'

interface Props {
  meetingId: string
  isAdmin: boolean
}

const noop = (): void => undefined

// The public meeting topics page. This layout hides <header>, <nav> and
// <footer> elements, so the top bar is a <div role="banner">.
//
// A signed-in admin gets the same page with different controls: ranked cards
// with status buttons instead of a like button, an undo bar, and a share bar
// pinned to the bottom.
export function MeetingAgendaPage({ meetingId, isAdmin }: Props) {
  const t = useTranslations('meetingAgenda')
  const agenda = useAgenda(meetingId, isAdmin ? 'top' : 'new')
  const { meeting, ideas } = agenda
  const statusFilter = useStatusFilter(ideas, agenda.sort)
  const admin = useAdminControls(ideas, agenda.changeStatus, statusFilter.keep)
  const [showJump, setShowJump] = useState(false)
  const linkedId = useLinkedTopic(ideas)
  // Counts the status changes, so each undo offer gets a fresh countdown.
  const [undoRound, setUndoRound] = useState(0)
  const stopJump = useRef(noop)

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
    // Focus first, inside the tap, so the phone keyboard opens.
    document.getElementById('topic-input')?.focus({ preventScroll: true })
    stopJump.current()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo({ top: 0 })
      return
    }
    // Scrolled frame by frame rather than with `behavior: 'smooth'`: focusing
    // opens the composer, and when its height animation measures itself it
    // puts the scroll position back, which cancels a native smooth scroll.
    const controls = animate(window.scrollY, 0, {
      duration: DUR.list,
      ease: EASE_OUT,
      onUpdate: (y) => window.scrollTo(0, y),
      onComplete: () => stopJump.current(),
    })
    // The reader's own scroll wins.
    const stop = () => {
      controls.stop()
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      stopJump.current = noop
    }
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchstart', stop, { passive: true })
    stopJump.current = stop
  }, [])

  useEffect(() => () => stopJump.current(), [])

  const adminChangeStatus = admin.changeStatus
  const changeStatus = useCallback(
    (id: string, next: DiscussionStatus) => {
      // Pressing the status a topic already has changes nothing and offers no undo.
      if (ideas.some((idea) => idea.id === id && idea.discussion_status !== next)) {
        setUndoRound((round) => round + 1)
      }
      adminChangeStatus(id, next)
    },
    [ideas, adminChangeStatus]
  )

  // A new topic is "חדש": under another status filter it would be sent and
  // never shown, so the filter goes back to "all" first.
  const { filter: activeFilter, setFilter } = statusFilter
  const addSubmitted = agenda.addSubmitted
  const onSubmitted = useCallback(
    (idea: MeetingIdea) => {
      if (activeFilter !== 'all' && activeFilter !== 'pending') setFilter('all')
      addSubmitted(idea)
    },
    [activeFilter, setFilter, addSubmitted]
  )

  // Status changes belong to the admin view, likes to the parent view.
  const ignore = useCallback(() => undefined, [])

  if (!meeting) {
    if (agenda.loadState === 'loading') {
      return <AgendaSkeleton backHref={isAdmin ? `/admin/meetings/${meetingId}` : '/'} />
    }
    // A meeting that did not load may have no admin page: the list is the way out.
    return (
      <AgendaMessage
        kind={agenda.loadState === 'not_found' ? 'not_found' : 'error'}
        backHref={isAdmin ? '/admin/meetings' : '/'}
      />
    )
  }

  const open = isMeetingOpen(meeting)
  const { visibleIdeas } = statusFilter

  const toolbar = (
    <AgendaToolbar
      sort={agenda.sort}
      onSortChange={agenda.setSort}
      filter={statusFilter.filter}
      onFilterChange={statusFilter.setFilter}
      counts={statusFilter.counts}
    />
  )
  const emptyList = (
    <p className="px-4 py-10 text-center text-[15px] leading-normal text-ag-ink-2">
      {t(ideas.length === 0 ? 'list.empty' : 'list.emptyFilter')}
    </p>
  )

  if (isAdmin) {
    const ranked = agenda.sort === 'top'
    return (
      <div className="min-h-screen bg-ag-canvas text-ag-ink">
        <AgendaHeader
          title={meeting.title}
          meetingDate={meeting.meeting_date}
          variant="admin"
          backHref={`/admin/meetings/${meetingId}`}
        />

        <div className="mx-auto max-w-xl">
          <div className="px-3 pt-3">
            <TopicForm
              meetingId={meetingId}
              isOpen={open}
              variant="admin"
              onSubmitted={onSubmitted}
              onInputChange={agenda.clearFresh}
            />
          </div>

          {toolbar}

          {/* relative: a leaving card is lifted out of the flow against this box. */}
          <section className="relative flex flex-col gap-2.5 px-3 pb-40 pt-1">
            {visibleIdeas.length === 0 && emptyList}
            <AnimatePresence initial={false} mode="popLayout">
              {visibleIdeas.map((idea, index) => (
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
                  onStatusChange={changeStatus}
                  reply={{
                    composing: admin.replyingId === idea.id,
                    nudge: admin.replyNudge,
                    onOpen: () => admin.openReply(idea.id),
                    onClose: () => admin.closeReply(idea.id),
                    onSave: (text) => agenda.saveReply(idea.id, text),
                  }}
                />
              ))}
            </AnimatePresence>
          </section>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto max-w-xl">
            <AnimatePresence>
              {admin.undoStatus && (
                <motion.div
                  key="undo"
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  // Springs in; leaves on a short tween, so a dismissed toast is gone quickly.
                  exit={{ opacity: 0, y: 12, transition: { duration: DUR.base, ease: EASE_OUT } }}
                  transition={SPRING}
                  className="px-3 pb-3"
                >
                  <UndoBar
                    statusLabel={t(`status.${admin.undoStatus}`)}
                    onUndo={admin.undo}
                    offerKey={undoRound}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="border-t border-ag-line bg-ag-surface/85 px-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-lg">
              <AdminShareBar url={meetingUrl(window.location.href)} shareText={t('share.text')} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-ag-canvas text-ag-ink">
      <AgendaHeader
        title={meeting.title}
        meetingDate={meeting.meeting_date}
        variant="parent"
        backHref="/"
        onShare={share}
      />

      <div className="mx-auto max-w-xl">
        <div className="m-2.5">
          <TopicForm
            meetingId={meetingId}
            isOpen={open}
            variant="parent"
            onSubmitted={onSubmitted}
            onInputChange={agenda.clearFresh}
          />
        </div>

        {toolbar}

        <section className="relative flex flex-col gap-2.5 px-3 pb-24 pt-1">
          {visibleIdeas.length === 0 && emptyList}
          <AnimatePresence initial={false} mode="popLayout">
            {visibleIdeas.map((idea) => (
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
            ))}
          </AnimatePresence>
        </section>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center">
        <AnimatePresence>
          {open && showJump && (
            <motion.button
              type="button"
              onClick={jumpToForm}
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 28 }}
              transition={SPRING}
              className={cn(
                'pointer-events-auto flex h-[52px] items-center gap-2 rounded-full bg-ag-navy px-[22px] text-[15px] font-semibold text-white shadow-ag-3',
                FOCUS_RING
              )}
            >
              <PencilLine aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
              {t('list.writeTopic')}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
