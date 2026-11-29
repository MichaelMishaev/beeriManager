import { test, expect, type Page } from '@playwright/test'
import { MEETING_ID, NOW, loginAsAdminCookie, stubAgendaApi, type AgendaStub, type StubOptions } from './fixtures'

// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

const cards = (page: Page) => page.getByTestId('topic-card')
const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
const rank = (page: Page, id: string) => card(page, id).getByTestId('rank-badge')
const tile = (page: Page, label: string) =>
  page.getByRole('group', { name: 'סינון לפי סטטוס' }).getByRole('button', { name: label })
const statusButton = (page: Page, id: string, label: string) =>
  card(page, id).getByRole('group', { name: 'סטטוס' }).getByRole('button', { name: label, exact: true })
const undoBar = (page: Page) => page.getByTestId('undo-bar')
const sent = (stub: AgendaStub, method: string) => stub.requests.filter((r) => r.method === method)
const order = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-idea-id')))

test.describe('Meeting topics page — admin view', () => {
  let stub: AgendaStub
  // Set by a nested describe before the page opens.
  let stubOptions: StubOptions = {}

  test.beforeEach(async ({ page, context }) => {
    await loginAsAdminCookie(context)
    stub = await stubAgendaApi(page, stubOptions)
    await page.clock.install({ time: new Date(NOW) })
    await page.goto(`/he/meetings/${MEETING_ID}`)
    // The page hydrates and then loads its data: wait for the first card.
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    // Dev server only: Next's error badge sits in the bottom corner, on top of
    // the share bar, and would swallow the clicks meant for it.
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
  })

  test('admin defaults to most important with ranks and count chips and no like button', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'הכי חשובים' })).toHaveAttribute('aria-pressed', 'true')
    expect(await order(page)).toEqual(['i2', 'i4', 'i1', 'i3'])

    const ids = ['i2', 'i4', 'i1', 'i3']
    for (const [index, id] of ids.entries()) {
      await expect(rank(page, id)).toHaveText(String(index + 1))
    }

    await expect(page.getByText('14 הורים')).toBeVisible()
    await expect(page.getByRole('button', { name: 'גם לי חשוב' })).toHaveCount(0)
    await expect(page.getByTestId('like-button')).toHaveCount(0)
  })

  test('filter tiles show counts and filter the list', async ({ page }) => {
    await expect(tile(page, 'הכול')).toHaveAttribute('aria-pressed', 'true')
    await expect(tile(page, 'הכול')).toContainText('4')
    await expect(tile(page, 'חדש')).toContainText('2')

    await tile(page, 'חדש').click()
    await expect(tile(page, 'חדש')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => order(page)).toEqual(['i1', 'i3'])
    await expect(rank(page, 'i1')).toHaveText('1')
    await expect(rank(page, 'i3')).toHaveText('2')
  })

  test('status change patches immediately and undo restores it', async ({ page }) => {
    await statusButton(page, 'i1', 'בטיפול').click()

    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    expect(sent(stub, 'PATCH')[0].url).toContain('/ideas/i1')
    expect(sent(stub, 'PATCH')[0].body).toEqual({ discussion_status: 'discussed' })
    await expect(undoBar(page)).toContainText('הסטטוס שונה ל״בטיפול״')
    await expect(statusButton(page, 'i1', 'בטיפול')).toHaveAttribute('aria-pressed', 'true')

    await undoBar(page).getByRole('button', { name: 'ביטול' }).click()
    await expect.poll(() => sent(stub, 'PATCH').length).toBe(2)
    expect(sent(stub, 'PATCH')[1].body).toEqual({ discussion_status: 'pending' })
    await expect(statusButton(page, 'i1', 'חדש')).toHaveAttribute('aria-pressed', 'true')
    await expect(undoBar(page)).toHaveCount(0)

    // Left alone, the bar goes away by itself.
    await statusButton(page, 'i1', 'טופל').click()
    await expect(undoBar(page)).toContainText('הסטטוס שונה ל״טופל״')
    await page.clock.runFor(5000)
    await expect(undoBar(page)).toHaveCount(0)
    expect(sent(stub, 'PATCH')).toHaveLength(3)
  })

  test('copy link failure shows a message and keeps the label', async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      })
    })
    await page.getByRole('button', { name: 'העתקה' }).click()

    await expect(page.getByText('לא הצלחנו להעתיק, העתיקו ידנית').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'העתקה' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'הועתק' })).toHaveCount(0)
  })

  test('copy link flips the label', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'העתקה' }).click()

    await expect(page.getByRole('button', { name: 'הועתק' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/he/meetings/${MEETING_ID}`)

    await page.clock.runFor(2500)
    await expect(page.getByRole('button', { name: 'העתקה' })).toBeVisible()
  })

  test('admin form is collapsed behind one row', async ({ page }) => {
    await expect(page.locator('#topic-input')).toBeHidden()
    await page.getByRole('button', { name: 'הוספת נושא' }).click()
    await expect(page.locator('#topic-input')).toBeVisible()
  })

  test('like endpoint is never called from the admin view', async ({ page }) => {
    await card(page, 'i1').getByText('9 הורים').click()
    await card(page, 'i2').click({ position: { x: 20, y: 20 } })
    await statusButton(page, 'i3', 'בטיפול').click()
    await expect.poll(() => sent(stub, 'PATCH').length).toBe(1)
    await page.clock.runFor(1000)

    expect(sent(stub, 'PUT')).toHaveLength(0)
  })

  test.describe('when saving a status fails', () => {
    test.beforeAll(() => {
      stubOptions = { patchStatus: 500 }
    })
    test.afterAll(() => {
      stubOptions = {}
    })

    test('failed status change rolls back, shows an error and offers no undo', async ({ page }) => {
      await statusButton(page, 'i1', 'בטיפול').click()

      await expect(page.getByText('שגיאה בעדכון הסטטוס').first()).toBeVisible()
      await expect(statusButton(page, 'i1', 'חדש')).toHaveAttribute('aria-pressed', 'true')
      await expect(undoBar(page)).toHaveCount(0)
      expect(sent(stub, 'PATCH')).toHaveLength(1)
    })
  })
})
