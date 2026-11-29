'use client'

import { format, isValid, parseISO } from 'date-fns'
import { he, ru } from 'date-fns/locale'
import { useLocale } from 'next-intl'
import { meetingDay } from '@/lib/meetings/date'

// The meeting day under the page title: the day in Israel, whatever zone the
// reader is in.
export function MeetingDate({ value }: { value: string }) {
  const locale = useLocale()
  const day = meetingDay(value)
  if (!day) return null
  const date = parseISO(day)
  if (!isValid(date)) return null

  return (
    <time data-testid="meeting-date" dateTime={day} className="text-[13px] leading-[1.3] text-[#B9D9E6]">
      {format(date, 'PPPP', { locale: locale === 'ru' ? ru : he })}
    </time>
  )
}
