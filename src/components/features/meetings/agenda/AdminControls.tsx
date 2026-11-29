'use client'

import { useEffect, useRef, useState } from 'react'
import { Copy, Share2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { DiscussionStatus, MeetingIdea } from '@/types'
import { STATUS_DOT_CLASS, STATUS_ORDER, STATUS_STYLES } from './TopicCard'
import type { StatusFilter } from './useAdminControls'

// The admin-only parts of the meeting topics page.

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D98BA]'

const COPIED_MS = 2500
const ERROR_TOAST_MS = 4000

// The status dot on a selected (dark) tile.
const TILE_DOT_ON: Record<DiscussionStatus, string> = {
  pending: 'border-[#FFBA00] bg-transparent',
  discussed: 'border-[#5CC4DE] bg-[#5CC4DE]',
  decided: 'border-white bg-white',
}

interface FilterTilesProps {
  ideas: MeetingIdea[]
  value: StatusFilter
  onChange: (value: StatusFilter) => void
}

export function FilterTiles({ ideas, value, onChange }: FilterTilesProps) {
  const t = useTranslations('meetingAgenda')
  const options: readonly StatusFilter[] = ['all', ...STATUS_ORDER]

  return (
    <div
      role="group"
      aria-label={t('admin.filterLabel')}
      className="grid grid-cols-4 gap-1.5 px-3 pb-2.5 pt-3"
    >
      {options.map((option) => {
        const selected = option === value
        const count =
          option === 'all' ? ideas.length : ideas.filter((idea) => idea.discussion_status === option).length
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option)}
            className={cn(
              'flex h-[62px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] px-1',
              FOCUS_RING,
              selected ? 'border-[#003153] bg-[#003153] text-white' : 'border-[#DDE5EA] bg-white text-[#10212B]'
            )}
          >
            <span className="text-[22px] font-bold leading-[1.1]">{count}</span>
            <span className="flex max-w-full items-center gap-[5px] whitespace-nowrap text-[13.5px] font-medium">
              {option !== 'all' && (
                <span
                  aria-hidden="true"
                  className={cn(STATUS_DOT_CLASS, selected ? TILE_DOT_ON[option] : STATUS_STYLES[option].dot)}
                />
              )}
              <span className="truncate">{option === 'all' ? t('admin.filterAll') : t(`status.${option}`)}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

interface UndoBarProps {
  statusLabel: string
  onUndo: () => void
}

export function UndoBar({ statusLabel, onUndo }: UndoBarProps) {
  const t = useTranslations('meetingAgenda')

  return (
    <div
      role="status"
      data-testid="undo-bar"
      className="flex min-h-[52px] items-center justify-between gap-2.5 rounded-[14px] bg-[#10212B] p-1 ps-4 text-white shadow-[0_6px_18px_rgba(0,49,83,0.3)]"
    >
      <span className="text-[15px] leading-[1.4]">{t('admin.statusChanged', { status: statusLabel })}</span>
      <button
        type="button"
        onClick={onUndo}
        className={cn(
          'h-11 min-w-[72px] shrink-0 rounded-[10px] bg-white/[0.14] px-3.5 text-[15px] font-bold text-[#FFD27A]',
          FOCUS_RING
        )}
      >
        {t('admin.undo')}
      </button>
    </div>
  )
}

interface AdminShareBarProps {
  url: string
  shareText: string
}

export function AdminShareBar({ url, shareText }: AdminShareBarProps) {
  const t = useTranslations('meetingAgenda')
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    },
    []
  )

  function shareOnWhatsApp() {
    const text = encodeURIComponent(`${shareText}\n${url}`)
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // No clipboard access (old browser, insecure page or permission denied).
      toast({ description: t('admin.copyFailed'), variant: 'destructive', duration: ERROR_TOAST_MS })
      return
    }
    if (copiedTimer.current) clearTimeout(copiedTimer.current)
    setCopied(true)
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS)
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={shareOnWhatsApp}
        className={cn(
          'flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#003153] px-2 text-base font-bold text-white',
          FOCUS_RING
        )}
      >
        <Share2 aria-hidden="true" className="h-[19px] w-[19px] shrink-0" />
        <span className="truncate">{t('admin.shareWhatsApp')}</span>
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        className={cn(
          'flex h-[52px] min-w-[104px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-[#C5D2DA] bg-white px-2 text-[15px] font-bold text-[#003153]',
          FOCUS_RING
        )}
      >
        <Copy aria-hidden="true" className="h-[17px] w-[17px] shrink-0" />
        <span aria-live="polite">{copied ? t('admin.copied') : t('admin.copy')}</span>
      </button>
    </div>
  )
}
