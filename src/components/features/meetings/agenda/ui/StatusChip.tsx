import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import type { DiscussionStatus } from '@/types'

export const STATUS_ORDER: readonly DiscussionStatus[] = ['pending', 'discussed', 'decided']

// chip: the status pill. dot: the status dot on a light background.
// dotOnDark: the dot on navy. thumb and thumbText: the selected segment of the
// admin status control.
export const STATUS_TONE: Record<
  DiscussionStatus,
  { chip: string; dot: string; dotOnDark: string; thumb: string; thumbText: string }
> = {
  pending: {
    chip: 'bg-ag-sun-50 text-ag-sun-700',
    dot: 'border-2 border-ag-sun-600',
    dotOnDark: 'border-2 border-ag-sun',
    thumb: 'bg-ag-sun-50',
    thumbText: 'text-ag-sun-700',
  },
  discussed: {
    chip: 'bg-ag-teal-50 text-ag-teal-700',
    dot: 'bg-ag-teal',
    dotOnDark: 'bg-ag-teal-300',
    thumb: 'bg-ag-teal-100',
    thumbText: 'text-ag-teal-700',
  },
  decided: {
    chip: 'bg-ag-navy text-white',
    dot: 'bg-ag-navy',
    dotOnDark: 'bg-ag-sky',
    thumb: 'bg-ag-navy',
    thumbText: 'text-white',
  },
}

export function StatusDot({ status, onDark = false }: { status: DiscussionStatus; onDark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'box-border h-2 w-2 shrink-0 rounded-full',
        onDark ? STATUS_TONE[status].dotOnDark : STATUS_TONE[status].dot
      )}
    />
  )
}

export function StatusChip({ status }: { status: DiscussionStatus }) {
  const t = useTranslations('meetingAgenda')

  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold',
        STATUS_TONE[status].chip
      )}
    >
      {/* Only the "decided" pill is dark. */}
      <StatusDot status={status} onDark={status === 'decided'} />
      {t(`status.${status}`)}
    </span>
  )
}
