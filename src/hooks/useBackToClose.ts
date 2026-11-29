'use client'

import { useEffect, useRef } from 'react'

// The ids of what is open, kept on the history entry so it survives leaving the page.
const openIds = (): string[] => (window.history.state as { bmOpen?: string[] } | null)?.bmOpen ?? []

/**
 * Makes the phone's Back button close an opened panel or dialog instead of
 * leaving the page (on the first page, instead of closing the app).
 *
 * Opening adds a history entry; Back removes it and closes. Closing by hand
 * removes the entry too. Returning to the page opens it again.
 *
 * `setOpen` must be stable, as a `useState` setter is.
 */
export function useBackToClose(id: string, isOpen: boolean, setOpen: (open: boolean) => void): void {
  const wasOpen = useRef(isOpen)

  useEffect(() => {
    if (openIds().includes(id)) setOpen(true)
    const sync = () => setOpen(openIds().includes(id))
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [id, setOpen])

  useEffect(() => {
    if (wasOpen.current === isOpen) return
    wasOpen.current = isOpen
    const ids = openIds()
    if (isOpen) {
      // The current state is copied so Next's router still recognises the entry.
      if (!ids.includes(id)) window.history.pushState({ ...window.history.state, bmOpen: [...ids, id] }, '')
    } else if (ids[ids.length - 1] === id) {
      window.history.back()
    }
  }, [id, isOpen])
}
