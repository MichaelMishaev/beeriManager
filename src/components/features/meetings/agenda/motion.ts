// Motion values for the meeting topics page.
export { EASE_OUT } from '@/components/ui/motion'

// Seconds, as framer-motion takes them.
export const DUR = { fast: 0.14, base: 0.22, slow: 0.36, list: 0.46 } as const

export const SPRING = { type: 'spring', stiffness: 500, damping: 35 } as const

// The compact bar's height, and the offset for anything that sticks below it.
export const COMPACT_BAR = 'h-[calc(3.25rem+env(safe-area-inset-top))]'
export const BELOW_COMPACT_BAR = 'top-[calc(3.25rem+env(safe-area-inset-top))]'
