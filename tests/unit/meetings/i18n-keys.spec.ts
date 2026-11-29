import { test, expect } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'

type Messages = { [key: string]: string | Messages }

function load(locale: 'he' | 'ru'): Messages {
  return JSON.parse(readFileSync(join(process.cwd(), 'messages', `${locale}.json`), 'utf8')) as Messages
}

function at(root: Messages, path: string): string | Messages | undefined {
  let node: string | Messages | undefined = root
  for (const part of path.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined
    node = node[part]
  }
  return node
}

function flatten(node: string | Messages | undefined, prefix = ''): Record<string, string> {
  if (node === undefined) return {}
  if (typeof node === 'string') return { [prefix]: node }
  return Object.entries(node).reduce<Record<string, string>>(
    (acc, [key, value]) => ({ ...acc, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
    {}
  )
}

const DETAIL = 'admin.records.meetings.detail'

// Keys Tasks 6-8 read. Listed here so a rename in one file cannot slip through.
const AGENDA_KEYS = [
  'header.committee', 'header.share', 'header.adminBadge',
  'header.whenToday', 'header.whenTomorrow', 'header.whenInDays', 'header.live', 'header.back',
  'form.nameLabel', 'form.namePlaceholder', 'form.sendingAs', 'form.changeName',
  'form.topicLabel', 'form.topicPlaceholder', 'form.charsLeft', 'form.charsLimit',
  'form.submit', 'form.submitting', 'form.privacy', 'form.sent',
  'form.errorName', 'form.errorTopicEmpty', 'form.errorTopicShort', 'form.errorSubmit', 'form.errorTooFast',
  'form.closedTitle', 'form.closedBody', 'form.addTopicRow',
  'form.newTopicTitle', 'form.close',
  'list.title', 'list.autoRefresh', 'list.sortLabel', 'list.sortNew', 'list.sortTop',
  'list.likeHint', 'list.empty', 'list.emptyFilter', 'list.mine',
  'list.loading', 'list.loadError', 'list.notFound', 'list.writeTopic',
  'list.sortAria', 'list.legendAria',
  'status.pending', 'status.discussed', 'status.decided',
  'statusMeaning.pending', 'statusMeaning.discussed', 'statusMeaning.decided',
  'like.button', 'like.count', 'like.ariaLike', 'like.ariaUnlike', 'like.ariaClosed', 'like.ariaListClosed',
  'like.error', 'like.tooFast', 'like.readonlyCaption', 'like.parentsCaption',
  'admin.filterLabel', 'admin.filterAll', 'admin.statusGroup', 'admin.rank',
  'admin.statusChanged', 'admin.undo', 'admin.statusError',
  'admin.shareWhatsApp', 'admin.copy', 'admin.copied', 'admin.copyFailed',
  'share.text', 'share.topicText', 'share.topicAria',
  'reply.marker', 'reply.author', 'reply.adminBadge', 'reply.repliedAt',
  'reply.replyButton', 'reply.placeholder', 'reply.nudgePlaceholder', 'reply.inputLabel',
  'reply.send', 'reply.sending', 'reply.publicNote', 'reply.cancel',
  'reply.edit', 'reply.delete', 'reply.deleteConfirm', 'reply.required',
  'reply.charsLeft', 'reply.limitReached', 'reply.saved', 'reply.deleted', 'reply.saveError',
  'reply.dismiss', 'reply.avatarLetter', 'reply.deleteError',
  'reply.composerTitle', 'reply.editTitle', 'reply.official',
]

test.describe('meeting agenda translations', () => {
  test('meetingAgenda keys match in he and ru and statuses are relabelled', () => {
    const he = load('he')
    const ru = load('ru')

    const heAgenda = flatten(at(he, 'meetingAgenda'))
    const ruAgenda = flatten(at(ru, 'meetingAgenda'))

    expect(Object.keys(heAgenda).sort()).toEqual([...AGENDA_KEYS].sort())
    expect(Object.keys(ruAgenda).sort()).toEqual(Object.keys(heAgenda).sort())
    for (const [key, value] of [...Object.entries(heAgenda), ...Object.entries(ruAgenda)]) {
      expect(value.trim(), `meetingAgenda.${key} is empty`).not.toBe('')
    }

    expect(at(he, `${DETAIL}.statusPending`)).toBe('חדש')
    expect(at(he, `${DETAIL}.statusDiscussed`)).toBe('בטיפול')
    expect(at(he, `${DETAIL}.statusDecided`)).toBe('טופל')
    expect(at(ru, `${DETAIL}.statusPending`)).toBe('Новая')
    expect(at(ru, `${DETAIL}.statusDiscussed`)).toBe('В работе')
    expect(at(ru, `${DETAIL}.statusDecided`)).toBe('Решена')

    expect(at(he, 'meetingAgenda.reply.author')).toBe('ועד ההורים')
    expect(at(ru, 'meetingAgenda.reply.author')).toBe('Родительский комитет')
    expect(at(he, 'meetingAgenda.reply.repliedAt')).toBe('השיב · {when}')
    expect(at(ru, 'meetingAgenda.reply.repliedAt')).toBe('Ответил · {when}')
    expect(at(he, `${DETAIL}.replyLabel`)).toBe('תגובת הוועד')
    expect(at(ru, `${DETAIL}.replyLabel`)).toBe('Ответ комитета')
    expect(at(he, `${DETAIL}.pdf.reply`)).toBe('תגובת הוועד')
    expect(at(ru, `${DETAIL}.pdf.reply`)).toBe('Ответ комитета')

    // the public page and the admin page must show the same labels
    for (const messages of [he, ru]) {
      expect(at(messages, 'meetingAgenda.status.pending')).toBe(at(messages, `${DETAIL}.statusPending`))
      expect(at(messages, 'meetingAgenda.status.discussed')).toBe(at(messages, `${DETAIL}.statusDiscussed`))
      expect(at(messages, 'meetingAgenda.status.decided')).toBe(at(messages, `${DETAIL}.statusDecided`))

      for (const key of ['likesCount', 'sortNew', 'sortTop', 'pdf.likes']) {
        const value = at(messages, `${DETAIL}.${key}`)
        expect(typeof value, `${DETAIL}.${key} is missing`).toBe('string')
        expect((value as string).trim()).not.toBe('')
      }
      expect(at(messages, `${DETAIL}.likesCount`)).toBe(at(messages, 'meetingAgenda.like.count'))
      expect(at(messages, `${DETAIL}.sortNew`)).toBe(at(messages, 'meetingAgenda.list.sortNew'))
      expect(at(messages, `${DETAIL}.sortTop`)).toBe(at(messages, 'meetingAgenda.list.sortTop'))
    }
  })
})
