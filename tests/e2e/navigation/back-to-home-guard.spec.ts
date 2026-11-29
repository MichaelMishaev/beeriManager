import { test, expect, type Page } from '@playwright/test'

// Read-only: only navigates public pages, so there is no test data to clean up.
// Regression: BackToHomeGuard used the instance-patched history.replaceState/pushState, so Next's router
// believed the page was `/he`, rewrote the address bar to `/he`, and a refresh then loaded the home page.

test.use({ viewport: { width: 375, height: 812 } })

const DEEP_PAGES = ['/he/kiss-and-ride', '/he/committee-corner']

for (const path of DEEP_PAGES) {
  test.describe(`Back-to-home guard on a directly opened deep link: ${path}`, () => {
    test('the address bar keeps the deep URL and the deep page stays on screen', async ({ page }) => {
      await page.addInitScript(() => {
        // Record every History API call made through the (Next-patched) window.history
        const w = window as unknown as { __h: string[] }
        w.__h = []
        for (const m of ['pushState', 'replaceState'] as const) {
          const original = history[m].bind(history)
          history[m] = (s: unknown, t: string, u?: string | URL | null) => {
            w.__h.push(`${m}(${u})`)
            return original(s, t, u)
          }
        }
      })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(1500) // let the guard (a post-mount effect) run

      expect(new URL(page.url()).pathname).toBe(path)
      expect(await page.evaluate(() => (window as unknown as { __h: string[] }).__h)).not.toContain('replaceState(/he)')
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/כל מה שקורה בבית הספר בארי/)
    })

    test('a refresh stays on the deep page (it used to load the home page)', async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(1500)
      const heading = await page.getByRole('heading', { level: 1 }).innerText()

      await page.reload()
      await page.waitForLoadState('networkidle')
      expect(new URL(page.url()).pathname).toBe(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    })

    test('Back from the deep page ends on the home page, not outside the app', async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(1500)

      await page.evaluate(() => history.back())
      await expect(page).toHaveURL(/\/he\/?$/)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/כל מה שקורה בבית הספר בארי/)
    })
  })
}

test('opening the home page directly does not insert extra history entries', async ({ page }) => {
  await page.goto('/he')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000)
  // about:blank + the home page itself
  expect(await page.evaluate(() => history.length)).toBe(2)
})

// regression: see gh#2 — on an Android phone, Back on the calendar closed the app.
test.describe('Back on the calendar stays in the app', () => {
  // A phone: touch input. The service worker would reload the page mid-test.
  test.use({ hasTouch: true, serviceWorkers: 'block' })

  // Local dev talks to the production database: block everything that writes.
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()))
  })

  const toggle = (page: Page) => page.getByRole('button', { name: /לוח השנה וחגים/ })

  async function openHome(page: Page) {
    await page.goto('/he')
    await page.waitForLoadState('networkidle')
  }

  test('home page: Back closes the open calendar instead of leaving', async ({ page }) => {
    await openHome(page)
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')

    await page.goBack()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    expect(new URL(page.url()).pathname).toBe('/he')
  })

  test('home page: closing the calendar by its button leaves no extra Back step', async ({ page }) => {
    await page.goto('/manifest.json')
    await openHome(page)
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await page.waitForTimeout(500)

    await page.goBack()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/manifest.json')
  })

  test('home page: Back from an event brings the calendar back, still open', async ({ page }) => {
    await openHome(page)
    await toggle(page).click()
    await page.goto('/he/help')
    await page.goBack()

    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true', { timeout: 30000 })
  })

  test('home page: Back closes the holidays dialog and leaves the calendar open', async ({ page }) => {
    await openHome(page)
    await toggle(page).click()
    const widget = page.getByRole('button', { name: /הצג את כל החגים/ })
    test.skip((await widget.count()) === 0, 'no upcoming holiday to open the dialog from')
    // The widget's title: its share button in the same row stops the tap.
    await widget.click({ position: { x: 40, y: 80 } })
    await expect(page.getByRole('dialog')).toBeVisible()

    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    expect(new URL(page.url()).pathname).toBe('/he')
  })

  // Chrome on Android skips history entries a page adds before the first tap, so
  // the guard's home entry alone cannot stop Back from closing the app. A close
  // watcher receives the Back press instead. Escape sends the same close request.
  test('calendar opened directly: Back before any tap goes home', async ({ page }) => {
    await page.goto('/he/calendar')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500)

    await page.keyboard.press('Escape')
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 30000 }).toBe('/he')
  })

  test('calendar opened directly: after a tap, history alone handles Back', async ({ page }) => {
    await page.goto('/he/calendar')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500)
    await page.getByRole('heading', { level: 1 }).tap()
    await page.getByRole('heading', { level: 1 }).click()

    await page.keyboard.press('Escape')
    await page.waitForTimeout(1500)
    expect(new URL(page.url()).pathname).toBe('/he/calendar')

    await page.goBack()
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 30000 }).toBe('/he')
  })
})
