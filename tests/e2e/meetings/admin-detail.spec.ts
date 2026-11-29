import { test, expect, type Page } from '@playwright/test'
import { MEETING_ID, buildIdeas, loginAsAdminCookie, stubAgendaApi } from './fixtures'

// Every meetings request is stubbed (see fixtures.ts) and nothing here clicks a
// write control: no real data is read from or written to the meeting, so there
// is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

const titleOf = (id: string) => {
  const found = buildIdeas().find((idea) => idea.id === id)
  if (!found) throw new Error(`unknown fixture idea ${id}`)
  return found.title
}

const headings = (page: Page) => page.getByRole('heading', { level: 4 })
const pdfRows = (page: Page) => page.locator('table tbody tr')

test.describe('Admin meeting detail page — likes and ranking', () => {
  test.beforeEach(async ({ page, context }) => {
    await loginAsAdminCookie(context)
    await stubAgendaApi(page)
    await page.goto(`/he/admin/meetings/${MEETING_ID}`)
    // The page hydrates and then loads its data: wait for the first idea.
    await expect(headings(page).first()).toBeVisible({ timeout: 20000 })
    // Dev server only: Next's error badge sits in the bottom corner and would
    // swallow clicks meant for the page.
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
  })

  test('detail page ranks ideas by likes and shows counts', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'הכי חשובים' })).toHaveAttribute('aria-pressed', 'true')

    const first = headings(page).first()
    await expect(first).toHaveText(/^1\./)
    await expect(first).toContainText(titleOf('i2'))
    await expect(headings(page).nth(1)).toContainText(titleOf('i4'))
    await expect(headings(page).nth(2)).toContainText(titleOf('i1'))
    await expect(headings(page).nth(3)).toContainText(titleOf('i3'))

    await expect(page.getByText('14 הורים')).toBeVisible()
  })

  test('status labels use the new names', async ({ page }) => {
    for (const label of ['חדש', 'בטיפול', 'טופל']) {
      await expect(page.getByRole('button', { name: label, exact: true }).first()).toBeVisible()
    }
  })

  test('pdf table follows the likes order', async ({ page }) => {
    await expect(page.locator('table thead tr')).toContainText('גם לי חשוב')

    await expect(pdfRows(page)).toHaveCount(4)
    await expect(pdfRows(page).first()).toContainText(titleOf('i2'))
    await expect(pdfRows(page).first().locator('td').first()).toHaveText('1')
    await expect(pdfRows(page).first().locator('td').last()).toHaveText('14')
    await expect(pdfRows(page).nth(1)).toContainText(titleOf('i4'))
    await expect(pdfRows(page).nth(2)).toContainText(titleOf('i1'))
    await expect(pdfRows(page).nth(3)).toContainText(titleOf('i3'))
  })

  test('sorting by newest reorders the list but not the pdf table', async ({ page }) => {
    await page.getByRole('button', { name: 'חדשים', exact: true }).click()

    await expect(page.getByRole('button', { name: 'חדשים', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(headings(page).first()).toHaveText(/^1\./)
    await expect(headings(page).first()).toContainText(titleOf('i1'))
    await expect(headings(page).nth(1)).toContainText(titleOf('i2'))

    await expect(pdfRows(page).first()).toContainText(titleOf('i2'))
  })

  test('detail page shows the committee reply', async ({ page }) => {
    const reply = buildIdeas().find((idea) => idea.id === 'i2')?.response_text
    if (!reply) throw new Error('fixture i2 has no reply')
    const line = page.locator('p').filter({ hasText: 'תגובת הוועד' }).filter({ hasText: reply })
    await expect(line).toBeVisible()
    // Only i2 and i4 have replies; i1 and i3 show none.
    await expect(page.locator('p').filter({ hasText: 'תגובת הוועד' })).toHaveCount(2)
  })

  test('pdf table has the reply column', async ({ page }) => {
    const reply = buildIdeas().find((idea) => idea.id === 'i2')?.response_text
    if (!reply) throw new Error('fixture i2 has no reply')
    await expect(page.locator('table thead tr')).toContainText('תגובת הוועד')
    await expect(pdfRows(page).first()).toContainText(reply)
    // i1 is the third row (likes order) and has no reply.
    await expect(pdfRows(page).nth(2)).toContainText(titleOf('i1'))
    await expect(pdfRows(page).nth(2).locator('td').nth(-2)).toHaveText('-')
  })
})
