'use client'

import type { ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { DUR, EASE_OUT } from '../motion'

// Opens and closes its children by height, pushing what follows down.
// With "reduce motion" on it opens and closes at once: framer-motion's own
// reduced-motion mode only stops transforms and layout, not height or opacity.
export function Collapse({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          // With "reduce motion" on it is mounted already open: an instant
          // transition would still land a frame or more after the mount.
          initial={reduce ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          data-collapse=""
          transition={reduce ? { duration: 0 } : { duration: DUR.slow, ease: EASE_OUT }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
