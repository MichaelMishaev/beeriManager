import { test, expect, type Page } from '@playwright/test'

// Read-only: local dev talks to the production database, so every non-GET
// request is blocked. Nothing is written and there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()))
})

const pathname = (page: Page) => new URL(page.url()).pathname

// The main navigation's logo, which always leads home.
const homeLogo = (page: Page) => page.locator('nav a:has(img[src*="logo-small"])')

const PUBLIC_PAGES = [
  'events', 'calendar', 'committees', 'committee-corner', 'class-committee-bylaws', 'municipal-bylaws',
  'mankal-circular', 'regulations', 'protocols', 'vendors', 'tickets', 'feedback', 'complaint', 'ideas',
  'grocery', 'my-grocery', 'my-lists', 'my-events', 'kiss-and-ride', 'help', 'groups/explanation',
  'surveys/skills', 'share', 'login',
]

test.describe('Every public page offers a way home', () => {
  for (const path of PUBLIC_PAGES) {
    test(`/he/${path}`, async ({ page }) => {
      await page.goto(`/he/${path}`)

      // A trial click fails if something is drawn on top of the logo.
      await homeLogo(page).click({ trial: true, timeout: 30000 })
    })
  }
})

test.describe('Landing page', () => {
  test('shows only its own top bar', async ({ page }) => {
    await page.goto('/he/landing')

    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 30000 })
    await expect(homeLogo(page)).toHaveCount(0)
  })

  test('its logo leads home', async ({ page }) => {
    await page.goto('/he/landing')
    await page.waitForLoadState('networkidle')

    await page.locator('nav').getByRole('link', { name: /בית ספר בארי/ }).click()
    await expect.poll(() => pathname(page), { timeout: 30000 }).toBe('/he')
  })

  test('its menu button opens the menu', async ({ page }) => {
    await page.goto('/he/landing')
    await page.waitForLoadState('networkidle')

    // The site footer has a <nav> of its own, so pick the page's top bar.
    const bar = page.locator('nav').filter({ hasText: 'התכניות' })
    await bar.getByRole('button').click()
    await expect(bar.getByRole('link', { name: 'התכניות' }).last()).toBeVisible()
  })
})
