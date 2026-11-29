import { test, expect, type Page } from '@playwright/test'
import { MEETING_ID, NOW, buildIdeas, loginAsAdminCookie, stubAgendaApi } from './fixtures'

// The main flows with "reduce motion" on: every state change still lands, and
// nothing is left half-way through an animation.
//
// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 390, height: 844 },
  serviceWorkers: 'block',
})

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

// The first frame after the field takes focus: the earliest paint that has the
// opened composer in it.
const PROBE_FRAMES = 1

const cards = (page: Page) => page.getByTestId('topic-card')
const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
const submit = (page: Page) => page.getByRole('button', { name: 'שליחה', exact: true })
const order = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-idea-id')))
const opacities = (page: Page) => cards(page).evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))

async function open(page: Page): Promise<void> {
  // Twelve topics, so the page is long enough to scroll.
  const base = buildIdeas()
  const filler = Array.from({ length: 8 }, (_, i) => ({ ...base[2], id: `more-${i}`, likes_count: 0 }))
  await stubAgendaApi(page, { ideas: [...base, ...filler] })
  await page.clock.install({ time: new Date(NOW) })
  await page.goto(`/he/meetings/${MEETING_ID}`)
  // The page hydrates and then loads its data: wait for the first card.
  await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
}

test.describe('Meeting topics page — reduced motion', () => {
  test('the page asks for reduced motion', async ({ page }) => {
    await open(page)
    expect(await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
  })

  test('parent: like, sort, composer and the floating button all work', async ({ page }) => {
    await open(page)

    await card(page, 'i1').getByTestId('like-button').click()
    await expect(card(page, 'i1').getByTestId('like-count')).toHaveText('10')

    await page.getByTestId('sort-chip').click()
    await expect.poll(async () => (await order(page)).slice(0, 4)).toEqual(['i2', 'i4', 'i1', 'i3'])

    await page.locator('#topic-input').click()
    await expect(submit(page)).toBeVisible()

    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect(page.getByRole('button', { name: 'כתיבת נושא' })).toBeVisible()

    await expect.poll(async () => [...new Set(await opacities(page))]).toEqual(['1'])
  })

  test('the composer opens at once, with no height or opacity animation', async ({ page }) => {
    await open(page)

    // Measured inside the page, PROBE_FRAMES after the field takes focus, so
    // the time Playwright needs to come back from the click is not part of it.
    await page.evaluate((frames) => {
      const field = document.getElementById('topic-input')
      field?.addEventListener(
        'focus',
        () => {
          const started = performance.now()
          let left = frames
          const measure = () => {
            if (left-- > 0) {
              requestAnimationFrame(measure)
              return
            }
            const nodes = [...(field.closest('form')?.querySelectorAll<HTMLElement>('[data-collapse]') ?? [])]
            ;(window as unknown as { __collapseProbe?: unknown }).__collapseProbe = {
              elapsed: performance.now() - started,
              wrappers: nodes.map((node) => ({
                opacity: getComputedStyle(node).opacity,
                open: node.offsetHeight > 0 && node.offsetHeight === node.scrollHeight,
              })),
            }
          }
          measure()
        },
        { once: true }
      )
    }, PROBE_FRAMES)

    await page.locator('#topic-input').click()
    await expect(submit(page)).toBeVisible()

    const probe = await page.waitForFunction(
      () => (window as unknown as { __collapseProbe?: { elapsed: number; wrappers: unknown[] } }).__collapseProbe
    )
    const result = await probe.jsonValue()
    // Both collapses are at their full height and opaque in that first frame.
    // The animated open starts it at height 0 and opacity 0.
    expect(result?.wrappers).toEqual([
      { opacity: '1', open: true },
      { opacity: '1', open: true },
    ])
    expect(result?.elapsed).toBeLessThan(100)
  })

  test('admin: a status change shows the undo bar at full opacity', async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await open(page)
    // Dev server only: Next's error badge sits on top of the bottom bar.
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })

    await card(page, 'i1')
      .getByRole('group', { name: 'סטטוס' })
      .getByRole('button', { name: 'בטיפול', exact: true })
      .click()

    const undo = page.getByTestId('undo-bar')
    await expect(undo).toBeVisible()
    // The bar's wrapper is what fades in.
    await expect
      .poll(() =>
        undo.evaluate((el) => [getComputedStyle(el).opacity, getComputedStyle(el.parentElement ?? el).opacity])
      )
      .toEqual(['1', '1'])
    await expect.poll(async () => [...new Set(await opacities(page))]).toEqual(['1'])
  })
})
