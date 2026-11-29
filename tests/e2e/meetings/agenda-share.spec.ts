import { test, expect, type Page } from '@playwright/test'
import type { MeetingIdea } from '../../../src/types'
import { MEETING_ID, NOW, buildIdeas, loginAsAdminCookie, stubAgendaApi, type StubOptions } from './fixtures'

// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
test.describe.configure({ mode: 'default' })

declare global {
  interface Window {
    __opened: string[]
  }
}

const PAGE_URL = `/he/meetings/${MEETING_ID}`
const TARGET = 'old-0'

const cards = (page: Page) => page.getByTestId('topic-card')
const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
const opened = (page: Page) => page.evaluate(() => window.__opened)
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const sharedText = async (page: Page) => new URL((await opened(page))[0]).searchParams.get('text') ?? ''

// Enough topics that the oldest one starts off screen.
function longList(): MeetingIdea[] {
  const [base] = buildIdeas()
  const older = Array.from({ length: 12 }, (_, index) => ({
    ...base,
    id: `old-${index}`,
    title: `test-נושא ישן ${index}`,
    likes_count: 0,
    created_at: `2026-11-${String(index + 1).padStart(2, '0')}T09:00:00Z`,
  }))
  return [...buildIdeas(), ...older]
}

async function open(page: Page, opts?: StubOptions, query = '') {
  const stub = await stubAgendaApi(page, opts)
  await page.addInitScript(() => {
    window.__opened = []
    window.open = (url) => {
      window.__opened.push(String(url))
      return null
    }
  })
  await page.clock.install({ time: new Date(NOW) })
  await page.goto(`${PAGE_URL}${query}`)
  await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
  return stub
}

async function expectShareOnEveryCard(page: Page) {
  const buttons = page.getByTestId('share-topic')
  await expect(buttons).toHaveCount(await cards(page).count())
  for (const button of await buttons.all()) {
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
}

test.describe('Meeting topics page — sharing one topic', () => {
  test('every card has a share button', async ({ page }) => {
    await open(page)
    await expectShareOnEveryCard(page)
  })

  test('share sends the title and topic link, also on a closed meeting', async ({ page }) => {
    const title = 'test-א & ב # ג?\nשורה'
    const ideas = buildIdeas().map((idea) => (idea.id === 'i4' ? { ...idea, title } : idea))
    await open(page, { ideas, meeting: { is_open: false, status: 'closed' } })
    await card(page, 'i4').getByTestId('share-topic').click()

    const [url] = await opened(page)
    expect(new URL(url).origin).toBe('https://wa.me')
    expect(await sharedText(page)).toBe(
      `נושא לפגישת ועד ההורים: ״${title}״\nhttp://localhost:4500${PAGE_URL}?topic=i4`
    )
  })

  test('admin cards can share too', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await open(page)
    await expectShareOnEveryCard(page)
  })

  for (const view of ['parent', 'admin'] as const) {
    test(`topic link scrolls to and highlights the topic (${view})`, async ({ page, context }) => {
      if (view === 'admin') await loginAsAdminCookie(context)
      await open(page, { ideas: longList() }, `?topic=${TARGET}`)

      await expect(card(page, TARGET)).toBeInViewport()
      await expect(card(page, TARGET)).toHaveAttribute('data-fresh', 'true')
    })
  }

  test('refresh does not scroll again', async ({ page }) => {
    const stub = await open(page, { ideas: longList() }, `?topic=${TARGET}`)
    await expect(card(page, TARGET)).toBeInViewport()
    const gets = () => stub.requests.filter((request) => request.method === 'GET').length
    const before = gets()

    await page.evaluate(() => window.scrollTo(0, 0))
    await page.clock.runFor(16000)

    await expect.poll(gets).toBeGreaterThan(before)
    await page.clock.runFor(500)
    expect(await scrollY(page)).toBe(0)
  })

  for (const query of ['?topic=nope', '?topic=%22%5D']) {
    test(`unknown topic shows the normal list (${query})`, async ({ page }) => {
      const errors: Error[] = []
      // With the service worker blocked, the app's updater throws on its missing
      // registration on every page: that error is not about the topic link.
      page.on('pageerror', (error) => {
        if (!error.message.includes("reading 'waiting'")) errors.push(error)
      })
      await open(page, { ideas: longList() }, query)

      expect(await scrollY(page)).toBe(0)
      expect(errors).toEqual([])
    })
  }

  test('meeting share drops the topic', async ({ page }) => {
    await open(page, undefined, '?topic=i1')
    // Opening on a topic can scroll far enough for the compact bar to add a second share button.
    await page.getByRole('button', { name: 'שיתוף בוואטסאפ', exact: true }).first().click()

    expect((await sharedText(page)).endsWith(PAGE_URL)).toBe(true)
  })

  test('admin meeting share drops the topic', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await open(page, undefined, '?topic=i1')
    await page.getByRole('button', { name: 'שליחת הקישור בוואטסאפ' }).click()

    expect((await sharedText(page)).endsWith(PAGE_URL)).toBe(true)
  })
})
