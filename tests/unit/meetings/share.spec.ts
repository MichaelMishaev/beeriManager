import { test, expect } from '@playwright/test'
import { meetingUrl, topicUrl } from '../../../src/lib/meetings/agenda'

const HREF = 'https://beeri.online/he/meetings/abc?topic=old&utm=1#x'

test.describe('topic share links', () => {
  test('meetingUrl drops query and hash', () => {
    expect(meetingUrl(HREF)).toBe('https://beeri.online/he/meetings/abc')
  })

  test('topicUrl sets only the topic', () => {
    expect(topicUrl(HREF, 'new')).toBe('https://beeri.online/he/meetings/abc?topic=new')
  })
})
