'use client'

import { useCallback } from 'react'
import { useRouter } from '@/i18n/navigation'

/**
 * The on-screen back button's action. It behaves like the phone's own Back
 * button: BackToHomeGuard has already put the home page underneath a page opened
 * straight from a WhatsApp link.
 *
 * `fallbackHref` is for a tab with no earlier page, e.g. one opened in a new tab.
 */
export function useGoBack(fallbackHref = '/') {
  const router = useRouter()

  return useCallback(() => {
    if (window.history.length > 1) router.back()
    else router.push(fallbackHref)
  }, [router, fallbackHref])
}
