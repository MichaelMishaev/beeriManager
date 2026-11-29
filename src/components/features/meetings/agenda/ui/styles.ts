// Class strings shared by the meeting topics page components.
// A solid 2px outline: at least 3:1 against the canvas, the cards and the sunken fills.
// The style is written as `[outline-style:solid]`, not `outline`: tailwind-merge
// (v3, Tailwind 4 rules) drops a bare `outline` next to `outline-2`, and without
// a style the browser falls back to its own `auto` ring.
export const FOCUS_RING =
  'focus-visible:[outline-style:solid] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ag-teal-600'

// On the navy banner and the dark undo toast the teal outline is too faint.
export const FOCUS_RING_ON_DARK = `${FOCUS_RING} focus-visible:outline-white`

// The round back button on the navy banner.
export const HEADER_BACK = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] transition-transform duration-150 active:scale-[0.92] ${FOCUS_RING_ON_DARK}`

export const SURFACE = 'rounded-ag-lg border border-ag-line bg-ag-surface shadow-ag-1'

// Keeps a scrolled-to element clear of the compact bar and what sticks below it.
export const SCROLL_CLEAR = 'scroll-mt-[calc(8rem+env(safe-area-inset-top))]'
