import { test, expect, type Page } from '@playwright/test'
import { MEETING_ID, NOW, buildIdeas, stubAgendaApi, type AgendaStub, type StubOptions } from './fixtures'

// Every request is stubbed (see fixtures.ts): nothing here reads or writes real
// data, so there is no test data to clean up.

// The service worker is blocked: it reloads the page once when it takes control
// (ServiceWorkerUpdater), and requests it handles would bypass page.route.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })

// One worker for this file: the dev server compiles slowly under parallel load.
test.describe.configure({ mode: 'default' })

const NAME = 'test-דנה'
const TOPIC = 'test-נושא לבדיקה'

async function open(page: Page, opts?: StubOptions, locale = 'he'): Promise<AgendaStub> {
  const stub = await stubAgendaApi(page, opts)
  await page.clock.install({ time: new Date(NOW) })
  await page.goto(`/${locale}/meetings/${MEETING_ID}`)
  // The page hydrates and then loads its data: wait for the first card.
  await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
  return stub
}

const cards = (page: Page) => page.getByTestId('topic-card')
const card = (page: Page, id: string) => page.locator(`[data-testid="topic-card"][data-idea-id="${id}"]`)
const like = (page: Page, id: string) => card(page, id).getByTestId('like-button')
const likeCount = (page: Page, id: string) => card(page, id).getByTestId('like-count')
const sortChip = (page: Page) => page.getByTestId('sort-chip')
const submit = (page: Page) => page.getByRole('button', { name: 'שליחה', exact: true })
const sent = (stub: AgendaStub, method: string) => stub.requests.filter((r) => r.method === method)
const order = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-idea-id')))

// The composer is one line until the topic field is focused; the name field
// and the send button only exist once it is open.
async function send(page: Page, name: string, topic: string) {
  await page.locator('#topic-input').click()
  await page.locator('#topic-input').fill(topic)
  await page.locator('#name-input').fill(name)
  await submit(page).click()
}

test.describe('Meeting topics page — parent view', () => {
  test('empty submit shows both field errors and sends nothing', async ({ page }) => {
    const stub = await open(page)
    await page.locator('#topic-input').click()
    await submit(page).click()

    await expect(page.getByText('צריך למלא שם')).toBeVisible()
    await expect(page.getByText('צריך לכתוב נושא או שאלה')).toBeVisible()
    await expect(page.locator('#name-input')).toBeFocused()
    expect(sent(stub, 'POST')).toHaveLength(0)
  })

  test('whitespace-only fields count as empty', async ({ page }) => {
    const stub = await open(page)
    await send(page, '   ', '   ')

    await expect(page.getByText('צריך למלא שם')).toBeVisible()
    await expect(page.getByText('צריך לכתוב נושא או שאלה')).toBeVisible()
    expect(sent(stub, 'POST')).toHaveLength(0)
  })

  test('one-character topic shows the short error', async ({ page }) => {
    const stub = await open(page)
    await send(page, NAME, 'א')

    await expect(page.getByText('קצר מדי, צריך לפחות 2 תווים')).toBeVisible()
    expect(sent(stub, 'POST')).toHaveLength(0)
  })

  test('send posts trimmed values, remembers the name and marks the topic as mine', async ({ page }) => {
    const stub = await open(page)
    await send(page, `  ${NAME}  `, `  ${TOPIC}  `)

    await expect(page.getByRole('status')).toHaveText('נשלח, תודה! הנושא שלך מופיע ראשון ברשימה')
    expect(sent(stub, 'POST')).toHaveLength(1)
    expect(sent(stub, 'POST')[0].body).toMatchObject({ submitter_name: NAME, title: TOPIC })

    const first = cards(page).first()
    await expect(first).toContainText(TOPIC)
    await expect(first.getByText('שלך', { exact: true })).toBeVisible()
    await expect(first).toHaveAttribute('data-fresh', 'true')
    await expect(page.getByText(`שולח/ת בשם ${NAME}`)).toBeVisible()
    await expect(sortChip(page)).toHaveAttribute('data-sort', 'new')

    await page.reload()
    await expect(cards(page).first()).toContainText(TOPIC)
    await page.locator('#topic-input').click()
    await expect(page.getByText(`שולח/ת בשם ${NAME}`)).toBeVisible()
    await expect(cards(page).first().getByText('שלך', { exact: true })).toBeVisible()
  })

  test('enter in the topic sends', async ({ page }) => {
    const stub = await open(page)
    await page.locator('#topic-input').click()
    await page.locator('#name-input').fill(NAME)
    await page.locator('#topic-input').fill(TOPIC)
    await page.locator('#topic-input').press('Enter')

    await expect(cards(page).first()).toContainText(TOPIC)
    expect(sent(stub, 'POST')).toHaveLength(1)
  })

  test('counter appears at 40 left and the field stops at 200', async ({ page }) => {
    await open(page)
    const topic = page.locator('#topic-input')

    await topic.fill('א'.repeat(159))
    await expect(page.getByText(/נשארו \d+ תווים/)).toHaveCount(0)
    await topic.fill('א'.repeat(160))
    await expect(page.getByText('נשארו 40 תווים')).toBeVisible()
    await expect(topic).toHaveAttribute('maxlength', '200')
  })

  test('inputs are at least 16px and controls at least 44px', async ({ page }) => {
    await open(page)
    await page.locator('#topic-input').click()

    for (const id of ['#name-input', '#topic-input']) {
      const size = await page.locator(id).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
      expect(size, id).toBeGreaterThanOrEqual(16)
    }

    const controls = [
      like(page, 'i1'),
      like(page, 'i4'),
      sortChip(page),
      page.getByRole('group', { name: 'סינון לפי סטטוס' }).getByRole('button', { name: 'הכול' }),
      submit(page),
      page.getByRole('button', { name: 'שיתוף בוואטסאפ' }),
    ]
    for (const control of controls) {
      const box = await control.boundingBox()
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
    }
  })

  test('like toggles optimistically and sends the final state after debounce', async ({ page }) => {
    const stub = await open(page)
    await expect(like(page, 'i1')).toContainText('גם לי חשוב')
    await like(page, 'i1').click()

    await expect(like(page, 'i1')).toHaveAttribute('aria-pressed', 'true')
    await expect(likeCount(page, 'i1')).toHaveText('10')
    expect(sent(stub, 'PUT')).toHaveLength(0)

    await page.clock.runFor(400)
    await expect.poll(() => sent(stub, 'PUT').length).toBe(1)
    expect(sent(stub, 'PUT')[0].url).toContain('/ideas/i1/like')
    expect(sent(stub, 'PUT')[0].body).toEqual({ liked: true })
    await expect(likeCount(page, 'i1')).toHaveText('10')
  })

  test('double tap on like ends unchanged and sends nothing', async ({ page }) => {
    const stub = await open(page)
    await like(page, 'i1').click()
    await like(page, 'i1').click()
    await page.clock.runFor(400)

    await expect(like(page, 'i1')).toHaveAttribute('aria-pressed', 'false')
    await expect(likeCount(page, 'i1')).toHaveText('9')
    await page.clock.runFor(1000)
    expect(sent(stub, 'PUT')).toHaveLength(0)
  })

  test('like rolls back when the server fails', async ({ page }) => {
    const stub = await open(page, { putStatus: 500 })
    await like(page, 'i1').click()
    await expect(likeCount(page, 'i1')).toHaveText('10')
    await page.clock.runFor(400)

    await expect(page.getByText('לא הצלחנו לשמור, נסו שוב').first()).toBeVisible()
    await expect(likeCount(page, 'i1')).toHaveText('9')
    await expect(like(page, 'i1')).toHaveAttribute('aria-pressed', 'false')
    expect(sent(stub, 'PUT')).toHaveLength(1)
  })

  test('like is disabled on a done topic', async ({ page }) => {
    const ideas = buildIdeas().map((idea) => (idea.id === 'i4' ? { ...idea, liked_by_me: true } : idea))
    const stub = await open(page, { ideas })

    await expect(like(page, 'i4')).toHaveAttribute('aria-disabled', 'true')
    await expect(like(page, 'i4')).toHaveAttribute('aria-pressed', 'false')
    await expect(like(page, 'i4')).toContainText('תמכו')
    await like(page, 'i4').click({ force: true })
    await page.clock.runFor(1000)

    await expect(likeCount(page, 'i4')).toHaveText('11')
    expect(sent(stub, 'PUT')).toHaveLength(0)
  })

  test('sort defaults to newest and can switch to most liked', async ({ page }) => {
    await open(page)
    await expect(sortChip(page)).toHaveAttribute('data-sort', 'new')
    expect(await order(page)).toEqual(['i1', 'i2', 'i3', 'i4'])

    await sortChip(page).click()
    await expect(sortChip(page)).toHaveAttribute('data-sort', 'top')
    await expect.poll(() => order(page)).toEqual(['i2', 'i4', 'i1', 'i3'])
  })

  test('sixty topics keep every card across sort and filter changes', async ({ page }) => {
    const base = buildIdeas()
    const start = Date.parse('2026-11-29T06:00:00Z')
    const ideas = Array.from({ length: 60 }, (_, i) => ({
      ...base[i % 4],
      id: `many-${i}`,
      likes_count: i % 17,
      created_at: new Date(start + i * 60_000).toISOString(),
    }))
    const errors: string[] = []
    // With service workers blocked, the PWA updater throws "reading 'waiting'": not this page's.
    page.on('pageerror', (error) => {
      if (!error.message.includes("'waiting'")) errors.push(error.message)
    })
    await open(page, { ideas })
    const filter = page.getByRole('group', { name: 'סינון לפי סטטוס' })

    await sortChip(page).click()
    await expect(sortChip(page)).toHaveAttribute('data-sort', 'top')
    await sortChip(page).click()
    await expect(sortChip(page)).toHaveAttribute('data-sort', 'new')
    await filter.getByRole('button', { name: 'חדש' }).click()
    await filter.getByRole('button', { name: 'הכול' }).click()

    await expect(cards(page)).toHaveCount(60)
    expect(await order(page)).toEqual(ideas.map((idea) => idea.id).reverse())
    expect(errors).toEqual([])
  })

  test('own like does not reorder until the next poll', async ({ page }) => {
    // i1 at 10: liking makes it 11, a tie with i4 that the newer i1 would win
    // if the list re-sorted on the like.
    const seeded = buildIdeas().map((idea) => (idea.id === 'i1' ? { ...idea, likes_count: 10 } : idea))
    const stub = await open(page, { ideas: seeded })
    await sortChip(page).click()
    await expect.poll(() => order(page)).toEqual(['i2', 'i4', 'i1', 'i3'])

    await like(page, 'i1').click()
    await expect(likeCount(page, 'i1')).toHaveText('11')
    await page.clock.runFor(400)
    await expect.poll(() => sent(stub, 'PUT').length).toBe(1)
    expect(await order(page)).toEqual(['i2', 'i4', 'i1', 'i3'])

    stub.setIdeas(
      seeded.map((idea) => (idea.id === 'i1' ? { ...idea, likes_count: 15, liked_by_me: true } : idea))
    )
    await page.clock.runFor(15000)
    await expect.poll(() => order(page)).toEqual(['i1', 'i2', 'i4', 'i3'])
    await expect(likeCount(page, 'i1')).toHaveText('15')
  })

  test('poll during an in-flight like keeps the local state', async ({ page }) => {
    const stub = await open(page, { putDelayMs: 20000 })
    const gets = sent(stub, 'GET').length
    await like(page, 'i1').click()
    await page.clock.runFor(15400)

    await expect.poll(() => sent(stub, 'GET').length).toBeGreaterThan(gets)
    expect(sent(stub, 'PUT')).toHaveLength(1)
    // Let the polled response (i1 still at 9, not liked) land before asserting.
    await page.waitForTimeout(500)
    await expect(likeCount(page, 'i1')).toHaveText('10')
    await expect(like(page, 'i1')).toHaveAttribute('aria-pressed', 'true')
  })

  test('likes on two topics are sent one at a time', async ({ page }) => {
    // A first-time device has no voter cookie: two like requests in flight at
    // once would each be issued a different voter key.
    const stub = await open(page, { putDelayMs: 1200 })
    await like(page, 'i1').click()
    await like(page, 'i3').click()
    await page.clock.runFor(400)

    await expect.poll(() => sent(stub, 'PUT').length).toBe(1)
    // The first answer is still pending: the second request must not start yet.
    await page.waitForTimeout(600)
    expect(sent(stub, 'PUT')).toHaveLength(1)

    await expect.poll(() => sent(stub, 'PUT').length, { timeout: 10000 }).toBe(2)
    const [first, second] = sent(stub, 'PUT')
    expect(first.url).toContain('/ideas/i1/like')
    expect(second.url).toContain('/ideas/i3/like')
    expect(first.finishedAt).toBeDefined()
    expect(second.startedAt).toBeGreaterThanOrEqual(first.finishedAt ?? Infinity)

    await expect.poll(() => second.finishedAt, { timeout: 10000 }).toBeDefined()
    await page.waitForTimeout(300)
    await expect(like(page, 'i1')).toHaveAttribute('aria-pressed', 'true')
    await expect(like(page, 'i3')).toHaveAttribute('aria-pressed', 'true')
    await expect(likeCount(page, 'i1')).toHaveText('10')
    await expect(likeCount(page, 'i3')).toHaveText('5')
    expect(sent(stub, 'PUT')).toHaveLength(2)
  })

  test('closed meeting hides the form and disables likes', async ({ page }) => {
    await open(page, { meeting: { is_open: false } })

    await expect(page.getByText('הרשימה סגורה לנושאים חדשים')).toBeVisible()
    await expect(page.locator('#topic-input')).toHaveCount(0)
    await expect(like(page, 'i1')).toHaveAttribute('aria-label', 'הרשימה סגורה (9 הורים)')
    await expect(like(page, 'i4')).toHaveAttribute('aria-label', 'הנושא נסגר (11 הורים)')
    await expect(like(page, 'i1')).toContainText('תמכו')
    const likes = page.getByTestId('like-button')
    await expect(likes).toHaveCount(4)
    for (const button of await likes.all()) {
      await expect(button).toHaveAttribute('aria-disabled', 'true')
    }
  })

  test('failed send keeps the text and adds no card', async ({ page }) => {
    const stub = await open(page, { postStatus: 500 })
    await send(page, NAME, TOPIC)

    await expect(page.getByText('שגיאה בשליחה, נסו שוב')).toBeVisible()
    await expect(page.locator('#topic-input')).toHaveValue(TOPIC)
    await expect(cards(page)).toHaveCount(4)
    expect(sent(stub, 'POST')).toHaveLength(1)
  })

  test('rate-limited send shows the too-fast message', async ({ page }) => {
    const stub = await open(page, { postStatus: 429 })
    await send(page, NAME, TOPIC)

    await expect(page.getByText('שלחתם הרבה נושאים, נסו שוב בעוד כמה דקות')).toBeVisible()
    await expect(page.getByText('שגיאה בשליחה, נסו שוב')).toHaveCount(0)
    await expect(page.locator('#topic-input')).toHaveValue(TOPIC)
    await expect(cards(page)).toHaveCount(4)
    expect(sent(stub, 'POST')).toHaveLength(1)
  })

  test('storage errors do not block sending', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new Error('QuotaExceededError')
      }
    })
    await open(page)
    await send(page, NAME, TOPIC)

    await expect(cards(page)).toHaveCount(5)
    await expect(cards(page).first()).toContainText(TOPIC)
  })

  test('long unbroken topic wraps without horizontal scroll', async ({ page }) => {
    const ideas = buildIdeas().map((idea) => (idea.id === 'i1' ? { ...idea, title: 'א'.repeat(200) } : idea))
    await open(page, { ideas })

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(390)
  })

  test('floating write button appears after scrolling and focuses the topic', async ({ page }) => {
    const base = buildIdeas()
    const ideas = Array.from({ length: 12 }, (_, i) => ({ ...base[i % 4], id: `many-${i}` }))
    await open(page, { ideas })
    const pill = page.getByRole('button', { name: 'כתיבת נושא' })
    await expect(pill).toHaveCount(0)

    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect(pill).toBeVisible()
    await pill.click()
    await expect(page.locator('#topic-input')).toBeFocused()
  })

  test('hebrew is RTL and russian is LTR with russian copy', async ({ page }) => {
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')

    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(like(page, 'i1')).toContainText('Мне тоже важно')
  })

  test('byline isolates the name and the date so mixed scripts do not scramble', async ({ page }) => {
    await open(page)
    await page.goto(`/ru/meetings/${MEETING_ID}`)
    await expect(cards(page).first()).toBeVisible({ timeout: 20000 })
    // i3 is from 26 Nov 2026, so it shows a Russian month name (today's topics show only HH:mm)
    const parts = page.locator('[data-testid="topic-card"][data-idea-id="i3"] bdi')
    await expect(parts).toHaveCount(2)
    await expect(parts.nth(0)).toHaveText('יוסי ברק')
    await expect(parts.nth(1)).toContainText('нояб')
  })
})
