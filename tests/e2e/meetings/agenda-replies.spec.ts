import { test, expect, type Page } from '@playwright/test'
import {
  MEETING_ID,
  NOW,
  buildIdeas,
  loginAsAdminCookie,
  stubAgendaApi,
  type AgendaStub,
  type StubOptions,
} from './fixtures'

// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

const cards = (page: Page) => page.getByTestId('topic-card')
const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
const sent = (stub: AgendaStub, method: string) => stub.requests.filter((r) => r.method === method)
const field = (page: Page) => page.getByRole('textbox', { name: 'תגובה להורים' })

async function open(page: Page, opts?: StubOptions, locale = 'he'): Promise<AgendaStub> {
  const stub = await stubAgendaApi(page, opts)
  await page.clock.install({ time: new Date(NOW) })
  await page.goto(`/${locale}/meetings/${MEETING_ID}`)
  // The page hydrates and then loads its data: wait for the first card.
  await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
  // Dev server only: Next's error badge sits in the bottom corner and would swallow clicks.
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
  return stub
}

test.describe('Meeting topic replies — parent view', () => {
  test('parent sees the reply thread', async ({ page }) => {
    await open(page)

    const thread = card(page, 'i2')
    await expect(thread.getByText('ועד ההורים')).toBeVisible()
    await expect(thread.getByText('תגובה רשמית', { exact: true })).toBeVisible()
    await expect(thread.getByText('הועבר לאב הבית, מחכים להצעת מחיר. נעדכן עד 10.12.')).toBeVisible()
    await expect(thread.getByText(/השיב ·/)).toBeVisible()

    await expect(card(page, 'i1').getByText('ועד ההורים')).toHaveCount(0)
    await expect(card(page, 'i1').getByText(/השיב ·/)).toHaveCount(0)
  })

  test('parent has no reply actions', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('button', { name: 'תגובה', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'עריכה', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'מחיקה', exact: true })).toHaveCount(0)
  })

  test('reply keeps line breaks', async ({ page }) => {
    const ideas = buildIdeas().map((idea) =>
      idea.id === 'i1' ? { ...idea, response_text: 'שורה 1\nשורה 2', responded_at: NOW } : idea
    )
    await open(page, { ideas })

    const text = card(page, 'i1').getByText('שורה 1', { exact: false })
    await expect(text).toBeVisible()
    expect(await text.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('pre-wrap')
    // The text node sits in a <bdi> so mixed-script text keeps its own direction.
    expect(await text.evaluate((el) => el.querySelector(':scope > bdi') !== null || el.tagName === 'BDI')).toBe(true)

    const lines = await text.evaluate((el) => {
      const rects = new Set<number>()
      const range = document.createRange()
      range.selectNodeContents(el)
      for (const rect of Array.from(range.getClientRects())) rects.add(Math.round(rect.top))
      return rects.size
    })
    expect(lines).toBeGreaterThanOrEqual(2)
  })

  test('long reply wraps without horizontal scroll', async ({ page }) => {
    const ideas = buildIdeas().map((idea) =>
      idea.id === 'i1' ? { ...idea, response_text: 'א'.repeat(500), responded_at: NOW } : idea
    )
    await open(page, { ideas })

    await expect(card(page, 'i1').getByText('אאאאאאאא', { exact: false })).toBeVisible()
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(width).toBeLessThanOrEqual(390)
  })

  test('russian reply copy', async ({ page }) => {
    await open(page, undefined, 'ru')

    const thread = card(page, 'i2')
    await expect(thread.getByText('Родительский комитет')).toBeVisible()
    await expect(thread.getByText(/Ответил ·/)).toBeVisible()
  })
})

test.describe('Meeting topic replies — admin view', () => {
  let stub: AgendaStub

  const replyButton = (page: Page, id: string) =>
    card(page, id).getByRole('button', { name: 'תגובה', exact: true })
  const send = (page: Page) => page.getByRole('button', { name: 'פרסום תשובה' })

  test.beforeEach(async ({ context }) => {
    await loginAsAdminCookie(context)
  })

  test('admin replies from תגובה', async ({ page }) => {
    stub = await open(page)

    await replyButton(page, 'i1').click()
    await expect(field(page)).toBeFocused()
    await field(page).fill('נבדוק מול העירייה')
    await send(page).click()

    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    expect(sent(stub, 'PATCH')[0].url).toContain('/ideas/i1')
    expect(sent(stub, 'PATCH')[0].body).toEqual({ response_text: 'נבדוק מול העירייה' })
    await expect(card(page, 'i1').getByText('נבדוק מול העירייה')).toBeVisible()
    await expect(card(page, 'i1').getByText(/השיב ·/)).toBeVisible()
    await expect(page.getByText('התגובה פורסמה', { exact: true })).toBeVisible()
    await expect(field(page)).toHaveCount(0)
    await expect(replyButton(page, 'i1')).toHaveCount(0)
  })

  test('whitespace reply is blocked and sends nothing', async ({ page }) => {
    stub = await open(page)

    await replyButton(page, 'i1').click()
    await field(page).fill('   ')
    await send(page).click()

    await expect(page.getByText('צריך לכתוב תגובה לפני השליחה')).toBeVisible()
    await expect(field(page)).toBeFocused()
    expect(sent(stub, 'PATCH')).toHaveLength(0)
  })

  test('admin edits a reply', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i2').getByRole('button', { name: 'עריכה', exact: true }).click()
    await expect(field(page)).toHaveValue('הועבר לאב הבית, מחכים להצעת מחיר. נעדכן עד 10.12.')
    await field(page).fill('המזגנים תוקנו')
    await send(page).click()

    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    expect(sent(stub, 'PATCH')[0].url).toContain('/ideas/i2')
    expect(sent(stub, 'PATCH')[0].body).toEqual({ response_text: 'המזגנים תוקנו' })
    await expect(card(page, 'i2').getByText('המזגנים תוקנו')).toBeVisible()
  })

  test('admin deletes a reply after confirming', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i2').getByRole('button', { name: 'מחיקה', exact: true }).click()
    await expect(card(page, 'i2').getByText('למחוק את התגובה?')).toBeVisible()
    expect(sent(stub, 'PATCH')).toHaveLength(0)

    await card(page, 'i2').getByRole('button', { name: 'מחיקה', exact: true }).click()

    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    expect(sent(stub, 'PATCH')[0].body).toEqual({ response_text: null })
    await expect(card(page, 'i2').getByText('ועד ההורים')).toHaveCount(0)
    await expect(page.getByText('התגובה נמחקה', { exact: true })).toBeVisible()
    await expect(replyButton(page, 'i2')).toBeVisible()
  })

  test('marking טופל without a reply opens the composer with the nudge', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i1').getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: 'טופל', exact: true }).click()

    await expect(field(page)).toBeVisible()
    await expect(field(page)).toHaveAttribute('placeholder', 'כתבו להורים מה הוחלט…')
    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    expect(sent(stub, 'PATCH')[0].body).toEqual({ discussion_status: 'decided' })
  })

  test('marking טופל opens the nudge composer without focusing it', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i1').getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: 'טופל', exact: true }).click()

    await expect(field(page)).toBeVisible()
    const focused = await field(page).evaluate((el) => document.activeElement === el)
    expect(focused).toBe(false)
  })

  test('nudge composer uses "לא עכשיו"', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i1').getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: 'טופל', exact: true }).click()
    await expect(field(page)).toBeVisible()
    // Both ways out say "לא עכשיו": the ✕ in the header and the button in the action row.
    await expect(card(page, 'i1').getByRole('button', { name: 'לא עכשיו', exact: true })).toHaveCount(2)
    await expect(card(page, 'i1').getByRole('button', { name: 'ביטול', exact: true })).toHaveCount(0)

    // A composer opened with תגובה keeps the plain label on both.
    await card(page, 'i1').getByRole('button', { name: 'לא עכשיו', exact: true }).last().click()
    await replyButton(page, 'i1').click()
    await expect(card(page, 'i1').getByRole('button', { name: 'ביטול', exact: true })).toHaveCount(2)
    await expect(card(page, 'i1').getByRole('button', { name: 'לא עכשיו', exact: true })).toHaveCount(0)
  })

  test('undo closes an empty nudge composer', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i1').getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: 'טופל', exact: true }).click()
    await expect(field(page)).toBeVisible()
    // The undo bar's button, not a "ביטול" in a composer.
    await page.getByTestId('undo-bar').getByRole('button', { name: 'ביטול', exact: true }).click()

    await expect(field(page)).toHaveCount(0)
  })

  test('draft survives a poll', async ({ page }) => {
    stub = await open(page)

    // Edit mode: the server row changes under the composer, so a regression that
    // re-initialised the draft from the polled idea would show up here.
    await card(page, 'i2').getByRole('button', { name: 'עריכה', exact: true }).click()
    await field(page).fill('הטיוטה של המנהל')
    stub.setIdeas(
      buildIdeas().map((idea) =>
        idea.id === 'i2' ? { ...idea, likes_count: 21, response_text: 'תגובה שונה מהשרת' } : idea
      )
    )
    await page.clock.runFor(15000)

    // The poll landed: the card shows the new like count.
    await expect(card(page, 'i2').getByTestId('like-chip')).toContainText('21')
    await expect(field(page)).toHaveValue('הטיוטה של המנהל')
  })

  test('saving one reply does not close another open composer', async ({ page }) => {
    stub = await open(page, { patchDelayMs: 1500 })

    await replyButton(page, 'i1').click()
    await field(page).fill('תגובה ראשונה')
    await send(page).click()
    // The first save is still in flight: open a second composer and type in it.
    await replyButton(page, 'i3').click()
    await field(page).fill('טיוטה שנייה')

    await expect(card(page, 'i1').getByText('תגובה ראשונה')).toBeVisible({ timeout: 10000 })
    await expect(card(page, 'i3').getByRole('textbox')).toHaveValue('טיוטה שנייה')
  })

  test('the send button shows the saving state', async ({ page }) => {
    stub = await open(page, { patchDelayMs: 1500 })

    await replyButton(page, 'i1').click()
    await field(page).fill('תגובה')
    await send(page).click()

    await expect(page.getByText('שולח…')).toBeVisible()
    await expect(send(page)).toBeDisabled()
    await expect(card(page, 'i1').getByText('תגובה', { exact: true }).last()).toBeVisible({ timeout: 10000 })
  })

  test('failed save keeps the text', async ({ page }) => {
    stub = await open(page, { patchStatus: 500 })

    await replyButton(page, 'i1').click()
    await field(page).fill('לא יישמר')
    await send(page).click()

    await expect(page.getByText('לא הצלחנו לשמור את התגובה', { exact: true })).toBeVisible()
    await expect(field(page)).toHaveValue('לא יישמר')
    await expect(card(page, 'i1').getByText(/השיב ·/)).toHaveCount(0)
  })

  test('reply composer spans the card with one focus ring', async ({ page }) => {
    stub = await open(page)

    await replyButton(page, 'i1').click()
    await expect(field(page)).toBeFocused()

    const fieldBox = await field(page).boundingBox()
    const cardBox = await card(page, 'i1').boundingBox()
    expect(fieldBox).not.toBeNull()
    expect(cardBox).not.toBeNull()
    // 28px is the card's inline padding: the field takes (nearly) all the room inside it.
    expect(fieldBox!.width).toBeGreaterThanOrEqual(0.9 * (cardBox!.width - 28))

    // The ring belongs to the box around the field, not to the field itself.
    const style = await field(page).evaluate((el) => {
      const computed = getComputedStyle(el)
      return { border: computed.borderTopWidth, outline: computed.outlineStyle }
    })
    expect(style).toEqual({ border: '0px', outline: 'none' })

    // The teal ring is on the box while the field has focus…
    const box = field(page).locator('xpath=..')
    const shadow = () => box.evaluate((el) => getComputedStyle(el).boxShadow)
    await expect.poll(shadow).toContain('rgba(13, 152, 186, 0.15)')
    // …and leaves it when focus moves to a button inside, which shows its own ring instead.
    await page.keyboard.press('Tab')
    const cancel = card(page, 'i1').getByRole('button', { name: 'ביטול', exact: true }).last()
    await expect(cancel).toBeFocused()
    await expect.poll(shadow).not.toContain('13, 152, 186')
    const outline = await cancel.evaluate((el) => {
      const computed = getComputedStyle(el)
      return { style: computed.outlineStyle, width: computed.outlineWidth, color: computed.outlineColor }
    })
    expect(outline).toEqual({ style: 'solid', width: '2px', color: 'rgb(10, 127, 156)' })
  })

  test('focus goes back to the card when the composer closes', async ({ page }) => {
    stub = await open(page)

    // Cancel: back to "תגובה".
    await replyButton(page, 'i1').click()
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveCount(0)
    await expect(replyButton(page, 'i1')).toBeFocused()

    // Publish: the reply button is gone, so "עריכה" under the new reply.
    await replyButton(page, 'i1').click()
    await field(page).fill('תשובה לבדיקת המיקוד')
    await send(page).click()
    const edit = card(page, 'i1').getByRole('button', { name: 'עריכה', exact: true })
    await expect(edit).toBeVisible()
    await expect(edit).toBeFocused()

    // Cancelling an edit: back to "עריכה".
    await edit.click()
    await expect(field(page)).toBeFocused()
    await card(page, 'i1').getByRole('button', { name: 'ביטול', exact: true }).last().click()
    await expect(edit).toBeFocused()
  })

  test('the untouched nudge composer leaves focus where it was', async ({ page }) => {
    stub = await open(page)

    const decided = card(page, 'i1').getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: 'טופל', exact: true })
    await decided.click()
    await expect(field(page)).toBeVisible()
    await expect(field(page)).not.toBeFocused()

    // Undo closes the nudge. Nobody was in it, so nothing is focused for them.
    await page.getByTestId('undo-bar').getByRole('button').click()
    await expect(field(page)).toHaveCount(0)
    await expect(replyButton(page, 'i1')).toBeVisible()
    await expect(replyButton(page, 'i1')).not.toBeFocused()
  })

  test('editing shows the edit title', async ({ page }) => {
    stub = await open(page)

    await card(page, 'i2').getByRole('button', { name: 'עריכה', exact: true }).click()

    await expect(card(page, 'i2').getByText('עריכת התגובה', { exact: true })).toBeVisible()
    await expect(card(page, 'i2').getByText('גלויה לכל ההורים שיש להם את הקישור', { exact: true })).toBeVisible()
  })

  test('only one composer at a time', async ({ page }) => {
    stub = await open(page)

    await replyButton(page, 'i1').click()
    await expect(field(page)).toHaveCount(1)
    await replyButton(page, 'i3').click()

    await expect(field(page)).toHaveCount(1)
    await expect(card(page, 'i3').getByRole('textbox')).toBeVisible()
    await expect(card(page, 'i1').getByRole('textbox')).toHaveCount(0)
    await expect(replyButton(page, 'i1')).toBeVisible()
  })
})

test.describe('Meeting topic replies — layout', () => {
  test.use({ viewport: { width: 320, height: 700 } })

  test('admin meta row fits at 320px in russian', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await open(page, undefined, 'ru')

    const overflow = await cards(page).evaluateAll((els) =>
      els
        .map((el) => ({ id: el.getAttribute('data-idea-id'), scroll: el.scrollWidth, client: el.clientWidth }))
        .filter((card) => card.scroll > card.client)
    )
    expect(overflow).toEqual([])
    // The controls must also stay inside the card, not just not scroll it.
    const outside = await cards(page).evaluateAll((els) =>
      els.flatMap((el) => {
        const box = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('button')).filter((button) => {
          const rect = button.getBoundingClientRect()
          return rect.left < box.left - 0.5 || rect.right > box.right + 0.5
        }).length
      })
    )
    expect(outside.every((count) => count === 0)).toBe(true)
  })

  test('reply composer and thread fit at 320px in russian', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await open(page, undefined, 'ru')

    await card(page, 'i1').getByRole('button', { name: 'Ответить', exact: true }).click()
    await expect(page.locator('#reply-input')).toBeFocused()
    // Long enough to bring the counter into the action row.
    await page.locator('#reply-input').fill('я'.repeat(480))

    for (const id of ['i1', 'i2']) {
      const outside = await card(page, id).evaluate((el) => {
        const box = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('button, textarea, [data-testid="reply-thread"] *')).filter((node) => {
          const rect = node.getBoundingClientRect()
          return rect.width > 0 && (rect.left < box.left - 0.5 || rect.right > box.right + 0.5)
        }).length
      })
      expect(outside).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  })
})
