'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useIsPresent } from 'framer-motion'
import { Copy, MessageCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from '@/hooks/use-toast'
import { UNDO_MS } from '@/lib/meetings/agenda'
import { cn } from '@/lib/utils'
import { Button } from './ui/Button'
import { FOCUS_RING_ON_DARK } from './ui/styles'

// The admin-only parts of the meeting topics page.

const COPIED_MS = 2500
const ERROR_TOAST_MS = 4000

interface UndoBarProps {
  statusLabel: string
  onUndo: () => void
  /** Changes with each status change, so the countdown starts again. */
  offerKey?: number
}

// The toast that follows a status change. The parent animates it in and out.
export function UndoBar({ statusLabel, onUndo, offerKey = 0 }: UndoBarProps) {
  const t = useTranslations('meetingAgenda')
  // False while the parent animates the toast out: it must not take a tap then.
  const present = useIsPresent()

  return (
    <div
      role="status"
      data-testid="undo-bar"
      className={cn(
        'relative flex min-h-[52px] items-center justify-between gap-2.5 rounded-ag-md bg-ag-ink p-1 ps-3.5 text-white shadow-ag-3',
        !present && 'pointer-events-none'
      )}
    >
      <span className="text-sm leading-[1.4]">{t('admin.statusChanged', { status: statusLabel })}</span>
      <button
        type="button"
        onClick={onUndo}
        tabIndex={present ? undefined : -1}
        className={cn(
          'h-11 min-w-[64px] shrink-0 rounded-ag-sm bg-white/[0.12] px-3.5 text-sm font-bold text-ag-gold transition-[background-color,transform] duration-150 hover:bg-white/20 active:scale-[.97]',
          FOCUS_RING_ON_DARK
        )}
      >
        {t('admin.undo')}
      </button>
      {/* Runs out as the offer does. It shrinks towards the end of the line. */}
      <motion.span
        key={offerKey}
        data-countdown
        aria-hidden="true"
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: UNDO_MS / 1000, ease: 'linear' }}
        className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 origin-right rounded-sm bg-white/35 ltr:origin-left"
      />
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
      <Button onClick={shareOnWhatsApp} className="h-[50px] min-w-0 flex-1 px-3">
        <MessageCircle aria-hidden="true" className="size-[18px] shrink-0" />
        <span className="truncate">{t('admin.shareWhatsApp')}</span>
      </Button>
      <Button variant="outline" onClick={() => void copyLink()} className="h-[50px] min-w-[104px] px-3">
        <Copy aria-hidden="true" className="size-[17px] shrink-0" />
        <span aria-live="polite">{copied ? t('admin.copied') : t('admin.copy')}</span>
      </Button>
    </div>
  )
}
