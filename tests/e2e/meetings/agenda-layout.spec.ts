import { test, expect, type Page } from '@playwright/test'
import { MEETING_ID, NOW, buildIdeas, loginAsAdminCookie, stubAgendaApi, type AgendaStub, type StubOptions } from './fixtures'

// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

const cards = (page: Page) => page.getByTestId('topic-card')
const order = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-idea-id')))
const filterChip = (page: Page, label: string) =>
  page.getByRole('group', { name: 'סינון לפי סטטוס' }).getByRole('button', { name: label })

async function open(page: Page, opts?: StubOptions, locale = 'he', referer?: string): Promise<AgendaStub> {
  const stub = await stubAgendaApi(page, opts)
  await page.clock.install({ time: new Date(NOW) })
  await page.goto(`/${locale}/meetings/${MEETING_ID}`, { referer })
  // The page hydrates and then loads its data: wait for the first card.
  await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
  return stub
}

test.describe('Meeting topics page — header and page states', () => {
  test('countdown chip and live dot show for an upcoming meeting', async ({ page }) => {
    await open(page)

    await expect(page.getByTestId('countdown-chip')).toHaveText('בעוד יומיים')
    await expect(page.getByText('מתעדכן', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'שיתוף בוואטסאפ' })).toHaveCount(1)
  })

  test('past open meeting shows no countdown and keeps the form', async ({ page }) => {
    await open(page, { meeting: { meeting_date: '2026-11-20T17:00:00Z' } })

    await expect(page.getByTestId('countdown-chip')).toHaveCount(0)
    await expect(page.locator('#topic-input')).toHaveCount(1)
  })

  test('russian countdown', async ({ page }) => {
    await open(page, undefined, 'ru')

    await expect(page.getByTestId('countdown-chip')).toHaveText('Через 2 дня')
  })

  test('compact bar appears only after the header scrolls away', async ({ page }) => {
    const base = buildIdeas()
    const ideas = Array.from({ length: 12 }, (_, i) => ({ ...base[i % 4], id: `many-${i}` }))
    await open(page, { ideas })
    const bar = page.getByTestId('compact-bar')
    await expect(bar).toHaveCount(0)

    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('test-נושאים לשיחה עם ההנהלה')

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(bar).toHaveCount(0)
  })

  test('loading shows skeleton cards', async ({ page }) => {
    await stubAgendaApi(page, { getDelayMs: 1500 })
    await page.clock.install({ time: new Date(NOW) })
    await page.goto(`/he/meetings/${MEETING_ID}`)

    await expect(page.getByTestId('agenda-skeleton')).toBeVisible({ timeout: 20000 })
    await expect(page.getByTestId('agenda-skeleton').getByRole('button', { name: 'חזרה', exact: true })).toBeVisible()
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    await expect(page.getByTestId('agenda-skeleton')).toHaveCount(0)
  })
})

test.describe('Meeting topics page — back button', () => {
  // The pages the button leads to are real ones: nothing but the stubbed
  // meeting routes may reach the API.
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort())
  })

  const back = (page: Page) => page.getByRole('button', { name: 'חזרה', exact: true })
  const pathname = (page: Page) => new URL(page.url()).pathname

  test('a parent who opened the link directly goes to the home page', async ({ page }) => {
    await open(page)

    await back(page).click()
    await expect.poll(() => pathname(page), { timeout: 30000 }).toBe('/he')
  })

  test('returns to the previous page of the site', async ({ page }) => {
    await page.goto('/manifest.json')
    // A same-site referrer is how BackToHomeGuard knows the page below is ours.
    await open(page, undefined, 'he', 'http://localhost:4500/manifest.json')

    await back(page).click()
    await expect.poll(() => pathname(page), { timeout: 30000 }).toBe('/manifest.json')
  })

  test('in a new tab opened by the admin list, goes to the meeting in the admin area', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await page.goto('/manifest.json')
    const opened = context.waitForEvent('page')
    await page.evaluate(() => void window.open(''))
    const tab = await opened
    await tab.route('**/api/**', (route) => route.abort())
    await open(tab, undefined, 'he', 'http://localhost:4500/he/admin/meetings')
    expect(await tab.evaluate(() => window.history.length)).toBe(1)

    await back(tab).click()
    await expect.poll(() => pathname(tab), { timeout: 30000 }).toBe(`/he/admin/meetings/${MEETING_ID}`)
  })

  test('stays reachable in the compact bar', async ({ page }) => {
    const base = buildIdeas()
    const ideas = Array.from({ length: 12 }, (_, i) => ({ ...base[i % 4], id: `many-${i}` }))
    await open(page, { ideas })

    await page.evaluate(() => window.scrollTo(0, 2000))
    const inBar = page.getByTestId('compact-bar').getByRole('button', { name: 'חזרה', exact: true })
    await expect(inBar).toBeInViewport()
    const box = await inBar.boundingBox()
    // Rounded: while the bar slides in, a 44px box can measure 43.9999995.
    expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44)
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  })

  test('a list that is not found still offers a way out', async ({ page }) => {
    await page.route(/\/api\/meetings\/[^/]+\/ideas/, (route) =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'stub error', code: 'not_found' }),
      })
    )
    await page.goto(`/he/meetings/${MEETING_ID}`)

    await expect(page.getByText('הרשימה לא נמצאה')).toBeVisible({ timeout: 20000 })
    await back(page).click()
    await expect.poll(() => pathname(page), { timeout: 30000 }).toBe('/he')
  })
})

test.describe('Meeting topics page — toolbar', () => {
  test('parents can filter by status, with counts', async ({ page }) => {
    await open(page)

    await expect(filterChip(page, 'הכול')).toContainText('4')
    await expect(filterChip(page, 'חדש')).toContainText('2')

    await filterChip(page, 'בטיפול').click()
    await expect.poll(() => order(page)).toEqual(['i2'])
    await expect(filterChip(page, 'בטיפול')).toHaveAttribute('aria-pressed', 'true')
  })

  test('an empty filter shows the empty-filter message', async ({ page }) => {
    await open(page, { ideas: buildIdeas().filter((i) => i.discussion_status !== 'decided') })

    await filterChip(page, 'טופל').click()
    await expect(page.getByText('אין כרגע נושאים בסטטוס הזה')).toBeVisible()
    await expect(cards(page)).toHaveCount(0)
  })

  test('ⓘ opens the status meanings', async ({ page }) => {
    await open(page)
    const info = page.getByRole('button', { name: 'מה המצבים אומרים' })
    await expect(info).toHaveAttribute('aria-expanded', 'false')

    await info.click()
    await expect(info).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText('הוועד מטפל')).toBeVisible()
    // aria-controls names the panel that opened.
    const panelId = await info.getAttribute('aria-controls')
    expect(panelId).toBeTruthy()
    await expect(page.locator(`#${panelId}`)).toContainText('הוועד מטפל')
  })

  test('keyboard focus shows a solid outline: teal on light, white on the banner', async ({ page }) => {
    await open(page)
    const outline = () =>
      page.evaluate(() => {
        const style = getComputedStyle(document.activeElement ?? document.body)
        return {
          style: style.outlineStyle,
          width: style.outlineWidth,
          offset: style.outlineOffset,
          color: style.outlineColor,
          visible: document.activeElement?.matches(':focus-visible') ?? false,
        }
      })

    // A filter chip, reached with the keyboard.
    await filterChip(page, 'חדש').focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(filterChip(page, 'חדש')).toBeFocused()
    // ag-teal-600: 4.3:1 on the canvas (the old 25% halo was about 1.3:1).
    expect(await outline()).toEqual({
      style: 'solid',
      width: '2px',
      offset: '2px',
      color: 'rgb(10, 127, 156)',
      visible: true,
    })

    // The share button sits on navy, where the outline is white.
    const share = page.getByRole('button', { name: 'שיתוף בוואטסאפ' })
    // The keyboard was used last, so focus moved by script shows the outline too.
    await share.focus()
    await expect(share).toBeFocused()
    expect(await outline()).toEqual({
      style: 'solid',
      width: '2px',
      offset: '2px',
      color: 'rgb(255, 255, 255)',
      visible: true,
    })
  })

  for (const [locale, name] of [
    ['he', 'מה המצבים אומרים'],
    ['ru', 'Что означают статусы'],
  ] as const) {
    test(`the ⓘ button is visible without scrolling the chip row (${locale})`, async ({ page }) => {
      await open(page, undefined, locale)

      await expect(page.getByRole('button', { name })).toBeInViewport()
    })
  }

  // The toolbar sticks one compact bar below the top: without the bar above
  // it, a blank strip would show there.
  for (const view of ['parent', 'admin', 'closed'] as const) {
    test(`the stuck toolbar always has the compact bar above it (${view})`, async ({ page, context }) => {
      if (view === 'admin') await loginAsAdminCookie(context)
      const base = buildIdeas()
      const ideas = Array.from({ length: 12 }, (_, i) => ({ ...base[i % 4], id: `many-${i}` }))
      await open(page, { ideas, ...(view === 'closed' ? { meeting: { is_open: false } } : {}) })
      const toolbar = page.getByTestId('agenda-toolbar')
      const top = () => toolbar.evaluate((el) => el.getBoundingClientRect().top)
      const naturalTop = (await top()) + (await page.evaluate(() => window.scrollY))
      const stickyLine = await toolbar.evaluate((el) => parseFloat(getComputedStyle(el).top))
      expect(stickyLine).toBe(52)
      await expect(toolbar).toHaveAttribute('data-stuck', 'false')

      // From just before the toolbar reaches its sticky line to well past it.
      // Positions are fractional, so the pixel either side of the line can go either way.
      for (const delta of [-20, -1, 0, 1, 2, 20, 400]) {
        await page.evaluate((y) => window.scrollTo(0, y), naturalTop - stickyLine + delta)
        const stuck = (await top()) <= stickyLine + 0.5
        if (delta <= -20) expect(stuck, `scroll ${delta}`).toBe(false)
        if (delta >= 2) expect(stuck, `scroll ${delta}`).toBe(true)
        if (stuck) await expect(page.getByTestId('compact-bar'), `scroll ${delta}`).toBeVisible()
      }
      await expect(toolbar).toHaveAttribute('data-stuck', 'true')
    })
  }
})

test.describe('Meeting topics page — composer', () => {
  const topic = (page: Page) => page.locator('#topic-input')
  const submit = (page: Page) => page.getByRole('button', { name: 'שליחה', exact: true })

  test('composer starts as one line and expands on focus', async ({ page }) => {
    await open(page)
    await expect(submit(page)).toHaveCount(0)
    await expect(page.locator('#name-input')).toHaveCount(0)

    await topic(page).click()
    await expect(submit(page)).toBeVisible()
    await expect(page.locator('#name-input')).toBeVisible()
    await expect(topic(page)).toBeFocused()

    await page.getByRole('button', { name: 'סגירה' }).click()
    await expect(submit(page)).toHaveCount(0)
  })

  test('only ✕ and Escape close the composer, and a draft is kept', async ({ page }) => {
    await open(page)
    await topic(page).click()
    await expect(submit(page)).toBeVisible()

    // Leaving it, even empty, never closes it: the cards below must not move.
    await page.locator('#name-input').click()
    await page.getByTestId('topic-title').first().click()
    await expect(topic(page)).not.toBeFocused()
    await page.waitForTimeout(500)
    await expect(submit(page)).toBeVisible()

    // Escape closes it while the topic is empty…
    await topic(page).focus()
    await page.keyboard.press('Escape')
    await expect(submit(page)).toHaveCount(0)

    // …and does nothing once there is a draft.
    await topic(page).click()
    await topic(page).fill('טיוטה')
    await page.keyboard.press('Escape')
    await page.getByTestId('topic-title').first().click()
    await page.waitForTimeout(500)
    await expect(submit(page)).toBeVisible()

    // ✕ closes it and keeps the draft, in one line.
    await page.getByRole('button', { name: 'סגירה' }).click()
    await expect(submit(page)).toHaveCount(0)
    await expect(topic(page)).toHaveValue('טיוטה')
    await expect.poll(async () => (await topic(page).boundingBox())?.height).toBeLessThanOrEqual(30)

    await topic(page).click()
    await expect(submit(page)).toBeVisible()
    await expect(topic(page)).toHaveValue('טיוטה')
  })

  // The composer used to fold when it lost focus, which moved the cards while
  // the tap that took the focus was still on its way: the like was lost.
  test('a like tapped while the empty composer is open lands, and nothing moves', async ({ page }) => {
    await open(page)
    await topic(page).click()
    await expect(submit(page)).toBeVisible()
    // The opening animation is over once the height is `auto` again.
    await expect
      .poll(() =>
        page.locator('form [data-collapse]').evaluateAll((els) => els.map((el) => (el as HTMLElement).style.height))
      )
      .toEqual(['auto', 'auto'])

    const like = page.locator('[data-testid="topic-card"][data-idea-id="i1"]').getByTestId('like-button')
    await expect(like).toHaveAttribute('aria-pressed', 'false')
    const before = await like.boundingBox()
    expect(before).not.toBeNull()

    // A real tap at a fixed point: down, a short hold, up.
    await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(80)
    await page.mouse.up()

    await expect(like).toHaveAttribute('aria-pressed', 'true')
    // Longer than the fold took (360ms).
    await page.waitForTimeout(600)
    const after = await like.boundingBox()
    expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(2)
    await expect(submit(page)).toBeVisible()
  })

  test('the whole collapsed row opens the composer, not only its one line', async ({ page }) => {
    await open(page)
    const form = page.locator('form').filter({ has: topic(page) })
    const close = page.getByRole('button', { name: 'סגירה' })

    // The pen badge.
    const badge = await form.locator('span[aria-hidden="true"]').first().boundingBox()
    expect(badge).not.toBeNull()
    await page.mouse.click(badge!.x + badge!.width / 2, badge!.y + badge!.height / 2)
    await expect(topic(page)).toBeFocused()
    await expect(submit(page)).toBeVisible()

    await close.click()
    await expect(submit(page)).toHaveCount(0)
    await expect(topic(page)).not.toBeFocused()

    // The row's top padding, and its bottom padding.
    for (const edge of ['top', 'bottom'] as const) {
      const row = await form.boundingBox()
      expect(row).not.toBeNull()
      expect(row!.height).toBeLessThan(70)
      const y = edge === 'top' ? row!.y + 5 : row!.y + row!.height - 5
      await page.mouse.click(row!.x + row!.width / 2, y)
      await expect(topic(page)).toBeFocused()
      await close.click()
      await expect(submit(page)).toHaveCount(0)
    }
  })

  test('sending under a status filter that hides new topics goes back to "all"', async ({ page }) => {
    await open(page)
    await filterChip(page, 'בטיפול').click()
    await expect.poll(() => order(page)).toEqual(['i2'])

    await topic(page).click()
    await topic(page).fill('test-נושא שנשלח תחת סינון')
    await page.locator('#name-input').fill('בודק')
    await submit(page).click()

    await expect(filterChip(page, 'הכול')).toHaveAttribute('aria-pressed', 'true')
    await expect(filterChip(page, 'בטיפול')).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await order(page))[0]).toBe('new-1')
    await expect(cards(page).first()).toContainText('test-נושא שנשלח תחת סינון')
    await expect(cards(page)).toHaveCount(5)
  })

  test('the "חדש" filter stays on when a topic is sent under it', async ({ page }) => {
    await open(page)
    await filterChip(page, 'חדש').click()
    await expect.poll(() => order(page)).toHaveLength(2)

    await topic(page).click()
    await topic(page).fill('test-נושא שנשלח תחת חדש')
    await page.locator('#name-input').fill('בודק')
    await submit(page).click()

    await expect.poll(async () => (await order(page))[0]).toBe('new-1')
    await expect(filterChip(page, 'חדש')).toHaveAttribute('aria-pressed', 'true')
    await expect(cards(page)).toHaveCount(3)
  })

  test('typed text survives a poll and the composer stays open', async ({ page }) => {
    const stub = await open(page)
    await topic(page).click()
    await topic(page).fill('טיוטה')
    await cards(page).first().evaluate((el) => el.setAttribute('data-probe', '1'))
    const gets = () => stub.requests.filter((r) => r.method === 'GET').length
    const before = gets()

    await page.clock.runFor(16000)
    await expect.poll(gets).toBeGreaterThan(before)

    await expect(topic(page)).toHaveValue('טיוטה')
    await expect(submit(page)).toBeVisible()
    await expect(cards(page).first()).toHaveAttribute('data-probe', '1')
  })

  test('the focused field is not hidden under the bars', async ({ page }) => {
    const base = buildIdeas()
    const ideas = Array.from({ length: 12 }, (_, i) => ({ ...base[i % 4], id: `many-${i}` }))
    await open(page, { ideas })

    await page.evaluate(() => window.scrollTo(0, 2000))
    await page.getByRole('button', { name: 'כתיבת נושא' }).click()
    await expect(topic(page)).toBeFocused()

    // The smooth scroll back to the top has to settle first.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    await expect
      .poll(() =>
        page.evaluate(() => {
          const field = document.getElementById('topic-input')
          if (!field) return false
          const box = field.getBoundingClientRect()
          return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === field
        })
      )
      .toBe(true)
  })
})

test.describe('Meeting topics page — card direction', () => {
  const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
  const left = async (page: Page, testId: string) =>
    (await card(page, 'i1').getByTestId(testId).boundingBox())?.x ?? NaN

  test('russian mirrors the card', async ({ page, context }) => {
    // Hebrew: the vote box is on the right of the title.
    await open(page)
    expect(await left(page, 'like-button')).toBeGreaterThan(await left(page, 'topic-title'))

    // Russian: on the left.
    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    expect(await left(page, 'like-button')).toBeLessThan(await left(page, 'topic-title'))

    // The admin's status thumb lands under the segment that was pressed.
    await loginAsAdminCookie(context)
    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    const pressed = card(page, 'i1').getByRole('group', { name: 'Статус' }).getByRole('button', { name: 'В работе', exact: true })
    await pressed.click()
    await expect(pressed).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(async () => {
        const button = await pressed.boundingBox()
        const thumb = await card(page, 'i1').locator('[data-thumb]').boundingBox()
        if (!button || !thumb) return false
        const x = thumb.x + thumb.width / 2
        const y = thumb.y + thumb.height / 2
        return x >= button.x && x <= button.x + button.width && y >= button.y && y <= button.y + button.height
      })
      .toBe(true)
  })
})

test.describe('Meeting topics page — narrow screens', () => {
  // Russian words are the longest on the page, and 320px is the narrowest phone.
  const sideScroll = (page: Page) =>
    page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))

  test('no horizontal scroll at 320px in russian, parent and admin', async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    await open(page, undefined, 'ru')

    let size = await sideScroll(page)
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)

    // The open composer is the widest state of the parent view.
    await page.locator('#topic-input').click()
    await expect(page.locator('#name-input')).toBeVisible()
    size = await sideScroll(page)
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)

    // The admin view, with the reply composer open.
    await loginAsAdminCookie(context)
    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    await page
      .locator('[data-testid="topic-card"][data-idea-id="i1"]')
      .getByRole('button', { name: 'Ответить', exact: true })
      .click()
    await expect(page.locator('#reply-input')).toBeVisible()
    size = await sideScroll(page)
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth)
  })
})

test.describe('Meeting topics page — vote-box captions', () => {
  // Each caption's text, and whether it stays on one line inside its box.
  const captions = (page: Page, testId: string) =>
    page.locator(`[data-testid="${testId}"] [data-caption]`).evaluateAll((els) =>
      els.map((el) => {
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight)
        return {
          text: el.textContent,
          fits: el.scrollWidth <= el.clientWidth,
          oneLine: el.getBoundingClientRect().height <= lineHeight * 1.5,
        }
      })
    )

  test('vote-box captions fit without wrapping (ru)', async ({ page, context }) => {
    await open(page, { meeting: { is_open: false } }, 'ru')
    const parent = await captions(page, 'like-button')
    expect(parent).toHaveLength(4)
    expect(parent.filter((caption) => !caption.fits || !caption.oneLine)).toEqual([])

    await loginAsAdminCookie(context)
    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    const admin = await captions(page, 'like-chip')
    expect(admin).toHaveLength(4)
    expect(admin.filter((caption) => !caption.fits || !caption.oneLine)).toEqual([])
  })
})

