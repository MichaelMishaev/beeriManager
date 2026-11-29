# Meeting Topics Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the look, layout and motion of `/[locale]/meetings/[id]` (parent and admin views) on a token-based design system, without changing data flow or behaviour.

**Architecture:**
- Tokens live in an additive Tailwind namespace `ag`. Small primitives live in `src/components/features/meetings/agenda/ui/`.
- The page is recomposed from these parts, top to bottom:
  - a large header that hands off to a compact fixed bar;
  - a sticky toolbar with sort, filters and the legend;
  - an animated card list;
  - an inline composer and an inline reply composer.
- `useAgenda` (sync logic) is not touched. Filtering moves into a pure `filterIdeas` plus a `useStatusFilter` hook, so a card the admin just re-statused stays visible.

**Tech Stack:**
- Next.js 14, React 18, TypeScript (strict), Tailwind 3 + `class-variance-authority`.
- framer-motion 12, already loaded app-wide, with `<MotionConfig reducedMotion="user">`.
- next-intl (he/ru), Playwright (unit + e2e).

**Spec:** `docs/superpowers/specs/2026-11-29-meeting-topics-redesign-design.md` (approved 2026-11-29). Approved mockup: `.superpowers/brainstorm/57966-1795979610/content/redesign-v1.html`.

## Global Constraints

- **Scope:**
  - No API, database or schema changes.
  - No change to `useAgenda` sync logic (polling, like queue, optimistic status, reply edits).
- **Leave alone:**
  - The global Tailwind and shadcn tokens. New tokens are additive, under `ag` only.
  - `/admin/meetings/[id]` and its PDF.
  - `agenda/SortToggle.tsx`, which the admin page imports.
  - `ThankYouPopup.tsx`.
- **No new npm dependencies.** Reuse `EASE_OUT` from `src/components/ui/motion.tsx`.
- **Copy:** no hard-coded UI text. Every key goes into both `messages/he.json` and `messages/ru.json` under `meetingAgenda`, and into `AGENDA_KEYS` in `tests/unit/meetings/i18n-keys.spec.ts` (exact match).
- **Sizing and accessibility:**
  - Touch targets are at least 44×44px. Inputs are at least 16px. Contrast meets AA.
  - `aria-pressed`, `aria-disabled`, `aria-label` and live regions keep today's meaning.
- **Markup:** no `<header>`, `<nav>` or `<footer>` elements on this page; `meetings/layout.tsx` hides them. Use `role="banner"` on a `div`.
- **Motion:**
  - No animation longer than about 460ms, apart from the 5s undo countdown bar.
  - State changes are instant; motion follows them.
  - CSS keyframes get `motion-safe:`.
- **These test IDs and ids keep working:**
  - test IDs `topic-card` (+ `data-idea-id`), `like-button`, `like-count`, `rank-badge`, `like-chip`, `undo-bar`, `reply-thread`, `share-topic`, `meeting-date`;
  - ids `#topic-input`, `#name-input`, `#reply-input`;
  - groups "סטטוס" and "סינון לפי סטטוס";
  - textbox "תגובה להורים".
- **Tests:** they stub every request (`tests/e2e/meetings/fixtures.ts`); nothing writes real data, because local dev uses the production database.
- **No commits** until the user asks. Don't touch the other session's uncommitted edits in `messages/he.json`, `messages/ru.json` (the `statsComplaints*` removal) or `src/components/features/admin/inbox/FeedbackPanel.tsx`.
- **The dev server must be running** for e2e: `npm run dev` on port 4500, which the user usually has up already. Test command style: `npx playwright test <paths> --project=chromium`.

## Review Focus

1. **320px width in Russian (longest copy).** No horizontal page scroll, and no button outside its card, in the parent and admin views. Tests: Task 8 (whole page) and the existing 320px admin test in Task 5.
2. **Fixed and sticky bars covering a focused field.** After the floating write button or the reply nudge, the field must be visible and not under the compact bar or toolbar. Test: Task 6.
3. **A poll arriving while the composer is open or a card is animating.** The text, the expanded state and the order must not reset, and cards must not replay their enter animation. Test: Task 6.
4. **Reduced motion.** Every flow still works, and nothing is left at opacity 0 or offset. Test: Task 8.
5. **Long lists (60 topics).** Sort and filter changes keep every card, in the right order, with no console errors. Test: Task 5.

---

### Task 1: Pure logic — countdown, filtering, counts

**Files:**
- Modify: `src/lib/meetings/date.ts`
- Modify: `src/lib/meetings/agenda.ts`
- Test: `tests/unit/meetings/date.spec.ts`, `tests/unit/meetings/agenda.spec.ts`

**Interfaces:**
- Produces, in `date.ts`:
  - `export type MeetingCountdown = { kind: 'today' } | { kind: 'tomorrow' } | { kind: 'inDays'; days: number }`
  - `export function meetingCountdown(value: string, now: Date): MeetingCountdown | null`
- Produces, in `agenda.ts`:
  - `export type StatusFilter = DiscussionStatus | 'all'`
  - `export function filterIdeas(ideas: readonly MeetingIdea[], filter: StatusFilter, keptIds: ReadonlySet<string>): MeetingIdea[]`
  - `export function countByStatus(ideas: readonly MeetingIdea[]): Record<StatusFilter, number>`

- [ ] **Step 1: Coordinate.** Send `SendMessage` to `beerimanager-75`. List every file this plan modifies: Tasks 1–8 "Files", plus `tailwind.config.ts` and the `agenda/ui/` folder. Wait for its OK. If there's no answer in about 10 minutes, do only files it never listed and ask the user.

- [ ] **Step 2: Write the failing unit tests.**

`date.spec.ts`, new `test.describe('meeting countdown')`. Use `now = new Date('2026-11-29T10:00:00Z')` (12:00 in Israel):

```ts
expect(meetingCountdown('2026-11-29T17:00:00Z', now)).toEqual({ kind: 'today' })
expect(meetingCountdown('2026-11-30T17:00:00Z', now)).toEqual({ kind: 'tomorrow' })
expect(meetingCountdown('2026-12-01T17:00:00Z', now)).toEqual({ kind: 'inDays', days: 2 })
expect(meetingCountdown('2026-12-13T17:00:00Z', now)).toEqual({ kind: 'inDays', days: 14 })
expect(meetingCountdown('2026-12-14T17:00:00Z', now)).toBeNull()      // 15 days
expect(meetingCountdown('2026-11-28T17:00:00Z', now)).toBeNull()      // past
expect(meetingCountdown('not a date', now)).toBeNull()
// 00:30 on 30 Nov in Israel: a meeting on 30 Nov is today
expect(meetingCountdown('2026-11-30T17:00:00Z', new Date('2026-11-29T22:30:00Z'))).toEqual({ kind: 'today' })
// across the end of DST (25 Oct 2026 in Israel)
expect(meetingCountdown('2026-10-26T17:00:00Z', new Date('2026-10-24T10:00:00Z'))).toEqual({ kind: 'inDays', days: 2 })
```

`agenda.spec.ts`, new `test.describe('status filter')`, using four ideas `a` (pending), `b` (discussed), `c` (decided), `d` (pending), in that order:
- `filterIdeas(x, 'all', new Set())` returns `[a,b,c,d]` (same order).
- `filterIdeas(x, 'pending', new Set())` returns `[a,d]`.
- `filterIdeas(x, 'pending', new Set(['c']))` returns `[a,c,d]`. A kept id stays in its place.
- `countByStatus(x)` equals `{ all: 4, pending: 2, discussed: 1, decided: 1 }`.

- [ ] **Step 3: Run the tests to verify they fail.**
Run: `npx playwright test tests/unit/meetings/date.spec.ts tests/unit/meetings/agenda.spec.ts --project=chromium`
Expected: FAIL (not exported).

- [ ] **Step 4: Implement.**
- `meetingCountdown`:
  - Compare `meetingDay(value)` with `meetingDay(now.toISOString())`. Parse both `yyyy-MM-dd` strings with `Date.UTC(y, m - 1, d)` and divide the difference by 86 400 000. This works on calendar days, so DST changes don't matter.
  - Results: 0 is `today`, 1 is `tomorrow`, 2–14 is `inDays`; anything else, or an invalid date, is `null`.
- `filterIdeas` keeps the input order and includes an idea if `filter === 'all'`, its status matches, or `keptIds.has(id)`.
- Move `StatusFilter` here from `useAdminControls.ts` and re-export it there so imports keep compiling.

- [ ] **Step 5: Run the tests to verify they pass.** Same command. Expected: PASS. Then run `npm run type-check`. Expected: no errors.

- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 2: Copy keys

**Files:**
- Modify: `messages/he.json`, `messages/ru.json` (inside `meetingAgenda` only)
- Modify: `tests/unit/meetings/i18n-keys.spec.ts` (`AGENDA_KEYS`)

**Interfaces:**
- Produces these keys (he / ru). Later tasks use them by these names.

| key | he | ru |
|---|---|---|
| `header.whenToday` | היום | Сегодня |
| `header.whenTomorrow` | מחר | Завтра |
| `header.whenInDays` | `{count, plural, two {בעוד יומיים} other {בעוד # ימים}}` | `{count, plural, one {Через # день} few {Через # дня} many {Через # дней} other {Через # дня}}` |
| `header.live` | מתעדכן | Обновляется |
| `list.sortAria` | `סדר הרשימה: {sort}` | `Порядок: {sort}` |
| `list.legendAria` | מה המצבים אומרים | Что означают статусы |
| `like.readonlyCaption` | תמכו | Поддержали |
| `like.parentsCaption` | הורים | родителей |
| `form.newTopicTitle` | נושא חדש לשיחה | Новая тема |
| `form.close` | סגירה | Закрыть |
| `reply.composerTitle` | תגובה לנושא | Ответ на тему |
| `reply.editTitle` | עריכת התגובה | Редактирование ответа |
| `reply.official` | תגובה רשמית | Официальный ответ |

- [ ] **Step 1: Add the 13 keys to `AGENDA_KEYS`.** Run `npx playwright test tests/unit/meetings/i18n-keys.spec.ts --project=chromium`. Expected: FAIL (keys missing).
- [ ] **Step 2: Add the keys to both message files.** Keep the files' existing order and formatting. Don't touch other namespaces.
- [ ] **Step 3: Run the same command.** Expected: PASS. Also run `node -e "JSON.parse(require('fs').readFileSync('messages/he.json'));JSON.parse(require('fs').readFileSync('messages/ru.json'))"` and expect no output.
- [ ] **Step 4: Checkpoint (no commit).**

---

### Task 3: Tokens, header and page states

**Files:**
- Modify: `tailwind.config.ts` (add to `theme.extend`)
- Create: `src/components/features/meetings/agenda/motion.ts`
- Create: `src/components/features/meetings/agenda/ui/styles.ts`
- Create: `src/components/features/meetings/agenda/AgendaHeader.tsx`
- Create: `src/components/features/meetings/agenda/AgendaStates.tsx`
- Modify: `src/components/features/meetings/agenda/MeetingDate.tsx` (add a `className?: string` prop, drop the hex)
- Modify: `src/components/features/meetings/MeetingAgendaPage.tsx` (use the header and states)
- Modify: `tests/e2e/meetings/fixtures.ts` (add `getDelayMs?: number` to `StubOptions`; delay GET answers by it)
- Test: `tests/e2e/meetings/agenda-layout.spec.ts` (new)

**Interfaces:**
- **Tailwind `extend`:**
  - `colors.ag`:
    - navy `#003153`, navy-700 `#0B4468`, navy-600 `#02436C`
    - teal `#0D98BA`, teal-300 `#5CC4DE`, teal-600 `#0A7F9C`, teal-700 `#075E74`, teal-50 `#E7F6FA`, teal-100 `#CDEEF5`
    - sky `#87CEEB`, sky-100 `#CFE6F0`
    - sun `#FFBA00`, sun-50 `#FFF5D6`, sun-600 `#B77900`, sun-700 `#6B4700`
    - gold `#FFD27A`
    - canvas `#F2F5F7`, surface `#FFFFFF`, sunken `#EEF2F5`
    - line `#E2E8EC`, line-strong `#C9D4DB`
    - ink `#0F1E28`, ink-2 `#3B4B56`, ink-3 `#66757F`
    - danger `#B3261E`, success `#12805C`, success-50 `#E4F4EC`
    - live `#4ADE80`
  - `borderRadius`: `ag-sm` 10px, `ag-md` 14px, `ag-lg` 20px.
  - `boxShadow`:
    - `ag-1`: `0 1px 2px rgba(15,30,40,.05), 0 1px 1px rgba(15,30,40,.03)`
    - `ag-2`: `0 8px 20px -8px rgba(15,30,40,.18), 0 2px 4px -2px rgba(15,30,40,.06)`
    - `ag-3`: `0 18px 36px -14px rgba(0,49,83,.45)`
  - `keyframes` + `animation`:
    - `ag-pulse`: a 2.2s infinite box-shadow ring from `rgba(74,222,128,.55)` to 0 at 7px;
    - `ag-shake`: 380ms translateX ±4px.
- **`motion.ts`:**
  - `export { EASE_OUT } from '@/components/ui/motion'`
  - `export const DUR = { fast: 0.14, base: 0.22, slow: 0.36, list: 0.46 } as const`
  - `export const SPRING = { type: 'spring', stiffness: 500, damping: 35 } as const`
  - `export const COMPACT_BAR = 'h-[calc(3.25rem+env(safe-area-inset-top))]'`
  - `export const BELOW_COMPACT_BAR = 'top-[calc(3.25rem+env(safe-area-inset-top))]'`
- **`ui/styles.ts`:**
  - `FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ag-teal/25'`
  - `SURFACE = 'rounded-ag-lg border border-ag-line bg-ag-surface shadow-ag-1'`
  - `SCROLL_CLEAR = 'scroll-mt-[calc(8rem+env(safe-area-inset-top))]'`
- **`AgendaHeader({ title, meetingDate, variant, onShare }: { title: string; meetingDate: string; variant: 'parent' | 'admin'; onShare?: () => void })`:**
  - The large navy gradient banner (`bg-gradient-to-br from-ag-navy to-ag-navy-600`, `pt-[calc(1rem+env(safe-area-inset-top))]`).
  - Eyebrow: `header.committee`, or for admin a lock icon + `header.adminBadge` in `text-ag-gold`.
  - A share icon button (parent only), with name `header.share` and size 44.
  - The title, 23px, `text-balance`.
  - The meta row: `<MeetingDate>`, then the countdown chip (`data-testid="countdown-chip"`, from `meetingCountdown(meetingDate, new Date())`, text from `header.when*`), then the live dot + `header.live`.
  - A 1px sentinel at the banner's bottom, watched by an IntersectionObserver. When it leaves the viewport, `AnimatePresence` mounts a fixed compact bar (`data-testid="compact-bar"`, `COMPACT_BAR`, `bg-ag-navy/90 backdrop-blur`, max width `max-w-xl` centred). It holds the title (one line, ellipsis) and, for parents, the share icon button (40px visual in a 44px hit area). It slides in from `y: '-100%'` over `DUR.base` with `EASE_OUT`.
  - The bar is **unmounted** while hidden, so at the top of the page there is exactly one "שיתוף בוואטסאפ" button.
- **`AgendaStates.tsx`:**
  - `AgendaSkeleton()` (`data-testid="agenda-skeleton"`, `role="status"`, sr-only `list.loading`): a header block plus 3 card placeholders, `motion-safe:animate-pulse`.
  - `AgendaMessage({ kind }: { kind: 'not_found' | 'error' })`: an icon (`SearchX` / `CloudOff`) plus `list.notFound` or `list.loadError`, `role="alert"`.

- [ ] **Step 1: Write the failing e2e spec `agenda-layout.spec.ts`.** Use 390×844, `serviceWorkers: 'block'`, clock at `NOW`, and the same `open()` pattern as `agenda-parent.spec.ts`.
  - `'countdown chip and live dot show for an upcoming meeting'`: the default stub (meeting on 1 Dec). Expect `getByTestId('countdown-chip')` to have text "בעוד יומיים", and "מתעדכן" to be visible.
  - `'past open meeting shows no countdown and keeps the form'`: `{ meeting: { meeting_date: '2026-11-20T17:00:00Z' } }`. Expect the countdown chip count 0 and `#topic-input` count 1.
  - `'russian countdown'`: `/ru/...`. The chip has text "Через 2 дня".
  - `'compact bar appears only after the header scrolls away'`: 12 ideas (as in the existing floating-button test). `compact-bar` count 0. Then `window.scrollTo(0, 2000)`. The compact bar is visible and contains the meeting title.
  - `'loading shows skeleton cards'`: `{ getDelayMs: 1500 }`. `agenda-skeleton` is visible, then the first `topic-card` is visible.

- [ ] **Step 2: Run it.** `npx playwright test tests/e2e/meetings/agenda-layout.spec.ts --project=chromium`. Expected: FAIL.
- [ ] **Step 3: Implement the tokens, `motion.ts`, `styles.ts`, `AgendaHeader`, `AgendaStates` and the `MeetingDate` prop.** Use them in `MeetingAgendaPage` for both views, replacing the two inline banners and the loader. The page background becomes `bg-ag-canvas text-ag-ink`.
- [ ] **Step 4: Run the new spec and the existing agenda specs.**
  - `npx playwright test tests/e2e/meetings/agenda-layout.spec.ts tests/e2e/meetings/agenda-parent.spec.ts tests/e2e/meetings/agenda-admin.spec.ts tests/e2e/meetings/agenda-share.spec.ts --project=chromium`
  - Expected: agenda-layout PASS. The others pass apart from any assertion on markup this task replaced. If one fails because of that, update it to the new markup in this step, keeping its intent.
- [ ] **Step 5: `npm run type-check && npm run lint`.** Expected: clean.
- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 4: Sticky toolbar — sort chip, status filters, legend

**Files:**
- Create: `agenda/ui/Chip.tsx`, `agenda/ui/Collapse.tsx`, `agenda/ui/StatusChip.tsx`, `agenda/useStatusFilter.ts`, `agenda/AgendaToolbar.tsx`
- Modify: `agenda/useAdminControls.ts`:
  - drop `filter` and `visibleIdeas`;
  - add a third parameter `onStatusChanged: (id: string) => void`, called in `changeStatus` before saving.
- Modify: `agenda/AdminControls.tsx` (delete `FilterTiles`)
- Modify: `MeetingAgendaPage.tsx`:
  - the toolbar goes in both views, after the composer;
  - remove the `SortToggle` import, the list title, `likeHint` and the legend line;
  - the list renders `statusFilter.visibleIdeas`.
- Test: `tests/e2e/meetings/agenda-parent.spec.ts`, `agenda-admin.spec.ts`, `agenda-layout.spec.ts`

**Interfaces:**
- Consumes: `filterIdeas`, `countByStatus`, `StatusFilter` (Task 1); `list.sortAria`, `list.legendAria` (Task 2); `DUR`, `SPRING`, `BELOW_COMPACT_BAR`, `FOCUS_RING` (Task 3).
- Produces:
  - **`StatusChip.tsx`:**
    - `export const STATUS_ORDER: readonly DiscussionStatus[]` (moved from `TopicCard`).
    - `export const STATUS_TONE: Record<DiscussionStatus, { chip: string; dot: string; dotOnDark: string; thumb: string; thumbText: string }>`, all class strings using `ag` tokens. pending is sun-50/sun-700 with a sun-600 ring dot. discussed is teal-50/teal-700 with a teal dot. decided is navy/white with a sky dot.
    - `StatusChip({ status }: { status: DiscussionStatus })`
    - `StatusDot({ status, onDark }: { status: DiscussionStatus; onDark?: boolean })`
  - **`Collapse({ open, children, className }: { open: boolean; children: ReactNode; className?: string })`:** `AnimatePresence initial={false}`; height 0 ↔ auto and opacity, `DUR.slow` with `EASE_OUT`, `overflow-hidden`.
  - **`Chip({ pressed, onClick, status, count, children }: { pressed: boolean; onClick: () => void; status?: DiscussionStatus; count?: number; children: ReactNode })`:** the `<button>` is `h-11` (a 44px hit area) and the visible pill is an inner `span`, `h-[38px] rounded-full`. Pressed is `bg-ag-navy text-white`. The count is tabular, after the label, so the accessible name is e.g. "חדש 2".
  - **`SortChip({ value, onChange }: { value: AgendaSort; onChange: (s: AgendaSort) => void })`:**
    - `data-testid="sort-chip"`, `data-sort={value}`, `aria-label={t('list.sortAria', { sort: label })}`.
    - The visible label is `list.sortNew` or `list.sortTop`.
    - A tap calls `onChange(value === 'top' ? 'new' : 'top')`.
    - The icon `motion.span` animates `rotate: value === 'top' ? 180 : 0` with `SPRING`.
  - **`useStatusFilter(ideas: readonly MeetingIdea[], sort: AgendaSort): { filter: StatusFilter; setFilter: (f: StatusFilter) => void; visibleIdeas: MeetingIdea[]; counts: Record<StatusFilter, number>; keep: (id: string) => void }`:**
    - `keep` adds to a kept-ids set, but only while `filter !== 'all'`.
    - The set clears when `setFilter` is called and when `sort` changes.
  - **`AgendaToolbar({ sort, onSortChange, filter, onFilterChange, counts }: {...})`:**
    - A sticky wrapper (`sticky ${BELOW_COMPACT_BAR} z-20 bg-ag-canvas/90 backdrop-blur`) holding one `overflow-x-auto` row.
    - In the row: `SortChip`, a 1px divider, a `role="group"` labelled `admin.filterLabel` containing a `Chip` per `['all', ...STATUS_ORDER]` (label `admin.filterAll` or `status.*`), and an ⓘ button (44px, `aria-label` `list.legendAria`, `aria-expanded`).
    - Below the row, `Collapse` with a panel of `StatusChip` + `statusMeaning.*` for each status.
    - A bottom hairline appears once the row is stuck, detected by an IntersectionObserver on a sentinel above it.

- [ ] **Step 1: Update the existing tests to the new sort control** (they fail until Step 3). Add `const sortChip = (page: Page) => page.getByTestId('sort-chip')` to both specs.
  - parent `'sort defaults to newest and can switch to most liked'`: `toHaveAttribute('data-sort', 'new')`, order `['i1','i2','i3','i4']`, click, `data-sort` is `top`, order `['i2','i4','i1','i3']`.
  - parent `'send posts trimmed values…'`: replace the "חדשים" `aria-pressed` assertion with `sortChip` `data-sort` `new`.
  - parent `'own like does not reorder until the next poll'`: switch the sort through `sortChip(page).click()`.
  - parent `'inputs are at least 16px and controls at least 44px'`: in the controls list, replace the two sort buttons with `sortChip(page)` and `page.getByRole('group', { name: 'סינון לפי סטטוס' }).getByRole('button', { name: 'הכול' })`.
  - parent `'closed meeting hides the form and disables likes'`: delete the `likeHint` assertion.
  - admin `'admin defaults to most important…'`: replace the "הכי חשובים" assertion with `sortChip` `data-sort` `top`.
  - admin `'filter tiles show counts and filter the list'`: rename to `'filter chips show counts and filter the list'`. The `tile` helper and the assertions stay as they are.
- [ ] **Step 2: Add new tests to `agenda-layout.spec.ts`.**
  - `'parents can filter by status, with counts'`: the group "סינון לפי סטטוס". "הכול" contains 4, "חדש" contains 2. Click "בטיפול". The order is `['i2']` and "בטיפול" has `aria-pressed` true.
  - `'an empty filter shows the empty-filter message'`: ideas with no `decided` one (`buildIdeas().filter(i => i.discussion_status !== 'decided')`). Click "טופל". "אין כרגע נושאים בסטטוס הזה" is visible.
  - `'ⓘ opens the status meanings'`: the button named "מה המצבים אומרים" starts `aria-expanded` false. Click it. It's now true, and "הוועד מטפל" is visible.
- [ ] **Step 3: Run the tests.** `npx playwright test tests/e2e/meetings/agenda-layout.spec.ts tests/e2e/meetings/agenda-parent.spec.ts tests/e2e/meetings/agenda-admin.spec.ts --project=chromium`. Expected: the updated and new tests FAIL.
- [ ] **Step 4: Implement the primitives, the hook and the toolbar, and wire them in.** In `MeetingAgendaPage`:
  - `const statusFilter = useStatusFilter(ideas, agenda.sort)`
  - `const admin = useAdminControls(ideas, agenda.changeStatus, statusFilter.keep)`
  - The admin rank is the index in `statusFilter.visibleIdeas`.
  - The empty list uses `list.empty` when `ideas.length === 0`, otherwise `list.emptyFilter`.
- [ ] **Step 5: Run the command again.** Expected: PASS. Then `npm run type-check && npm run lint`.
- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 5: Topic card, vote box, status control, animated list

**Files:**
- Create: `agenda/ui/VoteBox.tsx` (`VoteBox`, `AdminStat`, `RollingNumber`), `agenda/ui/Segmented.tsx`, `agenda/ui/Button.tsx`
- Modify: `agenda/TopicCard.tsx` (a rewrite on the primitives; same props; becomes `forwardRef<HTMLElement, TopicCardProps>` around a `motion.article`)
- Modify: `agenda/ShareTopicButton.tsx` (tokens, 44px, keep `data-testid="share-topic"`)
- Modify: `MeetingAgendaPage.tsx` (wrap both lists in `<AnimatePresence initial={false} mode="popLayout">`)
- Test: `agenda-parent.spec.ts`, `agenda-admin.spec.ts`, `agenda-share.spec.ts`

**Interfaces:**
- Consumes: `STATUS_ORDER`, `STATUS_TONE`, `StatusChip`, `StatusDot` (Task 4); `like.readonlyCaption`, `like.parentsCaption` (Task 2); `DUR`, `SPRING`, `EASE_OUT`, `SURFACE`, `FOCUS_RING` (Task 3).
- Produces:
  - **`RollingNumber({ value, testId }: { value: number; testId?: string })`:**
    - The visible digits sit in an `aria-hidden` grid cell. `AnimatePresence initial={false} mode="popLayout"` holds a `motion.span key={value}`, which enters from `y: dir*100%` and exits to `-dir*100%` over 0.26s with `EASE_OUT`. `dir` is +1 when the value goes up; keep the previous value in a ref.
    - Next to it, `<span className="sr-only" data-testid={testId}>{value}</span>` always holds exactly the current value, so text assertions never see two numbers mid-animation.
  - **`VoteBox({ count, pressed, enabled, ariaLabel, caption, onToggle }: { count: number; pressed: boolean; enabled: boolean; ariaLabel: string; caption: string; onToggle: () => void })`:**
    - A `<button data-testid="like-button" aria-pressed={pressed} aria-disabled={!enabled} aria-label={ariaLabel}>`, 64px wide and at least 78px tall, `rounded-[16px]`.
    - States:
      - open: `border-[1.5px] border-ag-line-strong bg-ag-surface`;
      - liked: `bg-ag-teal border-ag-teal text-white`, thumb filled;
      - read-only (`!enabled`): `bg-ag-sunken border-transparent`, icon at 55% opacity, `cursor-default`.
    - Content: thumb icon, `RollingNumber testId="like-count"`, and the caption (11px).
    - On a press that turns the like on: the thumb pop (`motion-safe:animate-[fb-like-pop_420ms_cubic-bezier(0.17,0.89,0.32,1.28)]`) and a one-off ring burst (`motion.span`, opacity .7 to 0, scale .9 to 1.18, 0.52s). `active:scale-[.93]`.
  - **`AdminStat({ count, rank }: { count: number; rank?: number })`:**
    - A `div data-testid="like-chip"` styled like the read-only `VoteBox`, with the caption `like.parentsCaption` and `RollingNumber`.
    - An sr-only `like.count` text.
    - When `rank` is set, a navy badge `data-testid="rank-badge"` with `aria-label={t('admin.rank', { rank })}` on its inline-start top corner.
  - **`Segmented<T extends string>(props: { groupId: string; label: string; options: readonly T[]; value: T; onChange: (v: T) => void; renderOption: (v: T, selected: boolean) => ReactNode; thumbClassName: (v: T) => string; optionClassName: (v: T, selected: boolean) => string })`:**
    - `role="group" aria-label={label}`, a 3-column grid on `bg-ag-sunken rounded-ag-md p-[3px]`.
    - Each option is a 44px `<button aria-pressed>`. The selected one renders `<motion.span layoutId={`${groupId}-thumb`} transition={SPRING} className={thumbClassName(value)} />` behind its label. `layoutId` handles RTL and LTR by itself.
  - **`Button` + `buttonVariants` (cva):**
    - `variant`: `primary` (navy), `quiet`, `outline`, `link` (teal-600 text).
    - `size`: `md` (`h-[46px]`), `lg` (`h-[50px] w-full`), `sm` (`h-11 px-2.5`).
    - `active:scale-[.97]`, `FOCUS_RING`.
  - **`TopicCard`** (same props as today):
    - The root is `motion.article` with `layout="position"`, `transition={{ layout: { duration: DUR.list, ease: EASE_OUT } }}`, `initial={{ opacity: 0, y: -10, scale: .98 }}`, `animate={{ opacity: 1, y: 0, scale: 1 }}` and `exit={{ opacity: 0, scale: .98 }}`.
    - It keeps `data-testid="topic-card"` and `data-idea-id`, and sets `data-fresh={isFresh ? 'true' : undefined}`.
    - When fresh: `ring-2 ring-ag-teal shadow-ag-2`. The ring fades out about 4s after mount (motion-safe); `data-fresh` stays.
    - Grid: `grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-3 p-3.5`, inside `SURFACE`.
    - **Parent body:**
      - a top row with `StatusChip` and `ShareTopicButton`;
      - the title (16px, `[overflow-wrap:anywhere]`);
      - the meta: the "שלך" pill + the `<bdi>` byline (as today).
      - The caption is `like.button` when enabled, otherwise `like.readonlyCaption`. Keep today's aria-labels and enabled/disabled rules exactly.
    - **Admin body:**
      - the title;
      - a meta line, `flex flex-wrap`, holding the byline, then an actions group pushed to the end (`ms-auto`): a `Button variant="link" size="sm"` labelled `reply.replyButton` (only when there's no reply and no open composer) and `ShareTopicButton`;
      - then `Segmented` (groupId `status-${idea.id}`, label `admin.statusGroup`) spanning both columns;
      - then the reply slot (Task 7 restyles it).
  - **`useAdminControls`** keeps everything else exactly as it is (undo, nudge, one composer at a time).

- [ ] **Step 1: Update the existing tests** (they fail until Step 3).
  - parent `'send posts trimmed values…'`: replace `toHaveCSS('border-top-width', '2px')` with `toHaveAttribute('data-fresh', 'true')`.
  - share `'topic link scrolls to and highlights the topic'`: the same replacement.
  - parent `'like is disabled on a done topic'`: also add `await expect(like(page, 'i4')).toContainText('תמכו')`.
  - parent `'closed meeting hides the form and disables likes'`: also add `await expect(like(page, 'i1')).toContainText('תמכו')`.
  - admin `'admin defaults…'`: replace `getByText('14 הורים')` with `await expect(card(page, 'i2').getByTestId('like-chip')).toContainText('14')`.
- [ ] **Step 2: Add new tests.**
  - admin `'a status change under a filter keeps the card until the filter changes'`:
    - Click `tile(page, 'חדש')`. The order is `['i1','i3']`.
    - `statusButton(page, 'i1', 'טופל').click()`. The order is still `['i1','i3']`, `statusButton(i1,'טופל')` has `aria-pressed` true, and `tile(page,'חדש')` contains "1".
    - Click `tile(page,'הכול')`, then `tile(page,'חדש')`. The order is `['i3']`.
  - parent `'sixty topics keep every card across sort and filter changes'` (Review Focus 5):
    - 60 ideas built from `buildIdeas()` with ids `many-0..59`, `likes_count = i % 17` and `created_at` spaced 1 minute apart.
    - Collect `page.on('pageerror')`.
    - Toggle `sortChip` twice, click "חדש" then "הכול".
    - The card count is 60, the order equals the `new` order (newest `created_at` first), and there are no page errors.
  - parent+admin `'russian mirrors the card'` (in `agenda-layout.spec.ts`), at `/ru/...`:
    - For i1, the `like-button` box's `x` is less than the title's `x`. The vote box is on the left in LTR.
    - As admin, after `statusButton(i1,'В работе')` (the ru `status.discussed`), the selected button's bounding box contains the centre of its `[data-thumb]` element. `Segmented` puts `data-thumb` on its `motion.span`.
    - In `/he/...`, the `like-button` box's `x` is greater than the title's `x`.
- [ ] **Step 3: Run the tests.** `npx playwright test tests/e2e/meetings/ --project=chromium`. Expected: the updated and new tests FAIL.
- [ ] **Step 4: Implement the primitives, the `TopicCard` rewrite, the `ShareTopicButton` restyle and the `AnimatePresence` lists.**
- [ ] **Step 5: Run the same command.** Expected: PASS for all agenda specs, including `'admin meta row fits at 320px in russian'` and every like, debounce and poll test. Then `npm run type-check && npm run lint`.
- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 6: Composer, closed card, floating write button

**Files:**
- Modify: `agenda/TopicForm.tsx` (rewrite; props become `{ meetingId: string; isOpen: boolean; variant: 'parent' | 'admin'; onSubmitted: (idea: MeetingIdea) => void; onInputChange?: () => void }`, and `collapsible` goes away)
- Modify: `MeetingAgendaPage.tsx` (pass `variant`; the floating write button uses `AnimatePresence` + `SPRING` and `Button`-style tokens, and keeps the name `list.writeTopic` and today's `jumpToForm` logic)
- Test: `agenda-parent.spec.ts`, `agenda-admin.spec.ts`, `agenda-layout.spec.ts`

**Interfaces:**
- Consumes: `Collapse`, `Button`, `SURFACE`, `FOCUS_RING`, `SCROLL_CLEAR`, `DUR`, `EASE_OUT`; `form.newTopicTitle`, `form.close`.
- Produces the composer structure. The textarea **must stay at one position in the tree** so focus survives expanding:
  - `<form>` holding:
    - `Collapse(open=expanded)`: the sent banner (`role="status"`, the check icon path drawing in) and a title row with `form.newTopicTitle` and a ✕ icon button named `form.close`.
    - A row: the pen badge (collapsed only, `aria-hidden`) and `<textarea id="topic-input">`. It has `rows` 1 when collapsed and 3 when expanded, auto-grows, uses `SCROLL_CLEAR`, and keeps the sr-only `<label>` `form.topicLabel`.
      - Collapsed: borderless, with placeholder `form.topicLabel` (parent) or `form.addTopicRow` (admin).
      - Expanded: `border-[1.5px] border-ag-line-strong rounded-ag-md` with the focus ring, and placeholder `form.topicPlaceholder`.
    - The topic error and counter (as today).
    - `Collapse(open=expanded)`: the name block (as today: the saved-name pill, or `#name-input`), the failure message, a `Button size="lg"` "שליחה" with the send icon, and the privacy note.
  - Expanding: `onFocus` of `#topic-input` sets `expanded`.
  - Collapsing: on ✕ (clears the topic text and blurs), or on a `focusout` that leaves the form while the topic is empty and `!tried && !sent && !submitting`.
  - Errors get `motion-safe:animate-ag-shake`.
  - **Closed** (`!isOpen`): a `SURFACE` card with a lock icon circle, `form.closedTitle` and `form.closedBody`. No textarea.
  - All validation, submit, saved-name, 429 and Enter-to-send behaviour stays exactly as it is today.

- [ ] **Step 1: Update the existing tests** (they fail until Step 3).
  - parent helper `send(page, name, topic)`: click `#topic-input`, fill the topic, fill `#name-input`, then click submit.
  - parent `'empty submit shows both field errors…'` and `'whitespace-only…'`: click `#topic-input` first.
  - parent `'inputs are at least 16px…'`: click `#topic-input` before measuring `#name-input`.
  - parent `'enter in the topic sends'` and `'counter appears at 40 left…'`: click `#topic-input` first if the test fills `#name-input`.
  - admin `'admin form is collapsed behind one row'`: rename it `'admin composer starts as one line'`.
    - `#topic-input` is visible with `placeholder` "הוספת נושא".
    - The "שליחה" button count is 0.
    - Click `#topic-input`. "שליחה" is visible.
- [ ] **Step 2: Add new tests to `agenda-layout.spec.ts`.**
  - `'composer starts as one line and expands on focus'`:
    - "שליחה" count 0 and `#name-input` count 0.
    - Click `#topic-input`. Both are visible and `#topic-input` is focused.
    - Click the button named "סגירה". "שליחה" count 0 again.
  - `'typed text survives a poll and the composer stays open'` (Review Focus 3):
    - Click `#topic-input` and fill "טיוטה".
    - `await page.clock.runFor(16000)`.
    - `#topic-input` has value "טיוטה" and "שליחה" is visible.
    - The first card did not remount: before the poll, set `data-probe` on it with `evaluate`; after the poll, it's still there.
  - `'the focused field is not hidden under the bars'` (Review Focus 2):
    - 12 ideas. `scrollTo(0, 2000)`, then click the floating button "כתיבת נושא".
    - `#topic-input` is focused.
    - `page.evaluate` of `document.elementFromPoint` at the textarea's centre returns the textarea itself.
- [ ] **Step 3: Run the tests.** `npx playwright test tests/e2e/meetings/agenda-parent.spec.ts tests/e2e/meetings/agenda-admin.spec.ts tests/e2e/meetings/agenda-layout.spec.ts --project=chromium`. Expected: FAIL.
- [ ] **Step 4: Implement `TopicForm`, the closed card and the floating button.**
- [ ] **Step 5: Run the same command.** Expected: PASS, including `'floating write button appears after scrolling and focuses the topic'`, `'closed meeting hides the form…'`, `'storage errors…'`, `'rate-limited…'` and `'failed send…'`. Then `npm run type-check && npm run lint`.
- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 7: Reply thread, reply composer, undo toast, share bar

**Files:**
- Modify: `agenda/ReplyThread.tsx`, `agenda/ReplyComposer.tsx` (same props)
- Modify: `agenda/AdminControls.tsx`: `UndoBar` becomes a toast, with the same props and `data-testid="undo-bar"`; `AdminShareBar` is restyled with the same props.
- Modify: `agenda/TopicCard.tsx` (the reply slot uses `Collapse`)
- Modify: `MeetingAgendaPage.tsx` (the undo bar sits in `AnimatePresence`; the bottom bar is `bg-ag-surface/85 backdrop-blur`)
- Modify: `messages/he.json`, `messages/ru.json`, changing these values:
  - `reply.send`: he "פרסום תשובה", ru "Опубликовать ответ";
  - `reply.replyButton`: he "תגובה", ru "Ответить" (unchanged);
  - `reply.publicNote`: he "גלויה לכל ההורים שיש להם את הקישור", ru "Видно всем родителям, у которых есть ссылка".
- Test: `agenda-replies.spec.ts`, `agenda-admin.spec.ts`

**Interfaces:**
- Consumes: `Button`, `Collapse`, `SURFACE`, `FOCUS_RING`, `SCROLL_CLEAR`, `SPRING`; `reply.composerTitle`, `reply.editTitle`, `reply.official`.
- **`ReplyThread`:**
  - A full-width bubble: `col-span-2 rounded-[16px] bg-ag-sunken border-s-[3px] border-ag-teal px-3 pb-3 pt-2.5`, keeping `data-testid="reply-thread"`.
  - Header row: a 22px navy avatar (`reply.avatarLetter`), `reply.author`, a `reply.official` tag and the `reply.repliedAt` text.
  - Body: `whitespace-pre-wrap` with `<bdi>`, 15px.
  - Admin only: a footer with `Button variant="link" size="sm"` for `reply.edit` and `reply.delete`. Today's delete-confirm flow and `reply.deleteError` handling stay.
- **`ReplyComposer`:**
  - One bordered box (`rounded-[16px] border-[1.5px] border-ag-line-strong`, `focus-within:border-ag-teal focus-within:ring-4 focus-within:ring-ag-teal/15`, `motion-safe:animate-ag-shake` on an empty send).
  - Header: `reply.editTitle` when `initialText !== ''`, otherwise `reply.composerTitle`. Under it, the eye icon + `reply.publicNote` on one line. A ✕ icon button named `reply.cancel` on the end side.
  - The borderless textarea `#reply-input` (sr-only label `reply.inputLabel`, 16px, auto-grow to 200px, `SCROLL_CLEAR`, Escape cancels).
  - The required alert and counter (as today).
  - An end-aligned action row: the counter on the start side, a quiet `Button` (`reply.dismiss` when nudged, otherwise `reply.cancel`), and a primary `Button` with the send icon + `reply.send`, showing `reply.sending` while saving.
  - The nudge still doesn't focus.
- **`UndoBar`:** `role="status"`, `bg-ag-ink text-white rounded-ag-md shadow-ag-3`. The parent's `AnimatePresence` animates it from `y: 24, scale: .98` to rest with `SPRING`. It has a 2px countdown bar (`motion.span`, `scaleX` 1 to 0 over `UNDO_MS / 1000`, linear, origin at inline-start). The undo button is `text-ag-gold`.

- [ ] **Step 1: Update the existing tests** (they fail until Step 3).
  - `agenda-replies.spec.ts`:
    - the `replyButton` helper's name "השב" becomes "תגובה" (exact);
    - the `send` helper's name "שליחת תגובה" becomes "פרסום תשובה";
    - any assertion on the old `publicNote` text uses the new text;
    - rename the test titles that mention "השב".
- [ ] **Step 2: Add new tests to `agenda-replies.spec.ts`.**
  - `'reply composer spans the card with one focus ring'`:
    - Click `replyButton(i1)`.
    - `(await field(page).boundingBox()).width` is at least `0.9 × ((await card(page,'i1').boundingBox()).width − 28)`.
    - The field's computed `border-top-width` is "0px" and `outline-style` is "none".
  - `'editing shows the edit title'`: on i2 (which has a reply), click "עריכה". "עריכת התגובה" is visible.
- [ ] **Step 3: Run the tests.** `npx playwright test tests/e2e/meetings/agenda-replies.spec.ts tests/e2e/meetings/agenda-admin.spec.ts --project=chromium`. Expected: FAIL.
- [ ] **Step 4: Implement it, and change the three copy values in both message files.**
- [ ] **Step 5: Run the same command plus `tests/unit/meetings/`.** Expected: PASS, including the nudge, undo-closes-empty-nudge, draft-survives-poll, one-composer and `'admin meta row fits at 320px in russian'` tests. Then `npm run type-check && npm run lint`.
- [ ] **Step 6: Checkpoint (no commit).**

---

### Task 8: Guard, reduced motion, narrow screens, docs, visual check

**Files:**
- Create: `tests/unit/meetings/tokens.spec.ts`
- Create: `tests/e2e/meetings/agenda-motion.spec.ts`
- Modify: `tests/e2e/meetings/agenda-layout.spec.ts`
- Modify: `docs/features/meetings/README.md`
- Delete: nothing. `SortToggle.tsx` stays for the admin page.

- [ ] **Step 1: Write the guard test `tokens.spec.ts`.**
  - It reads `src/components/features/meetings/MeetingAgendaPage.tsx` and every `.ts`/`.tsx` under `src/components/features/meetings/agenda/` except `SortToggle.tsx`.
  - It expects `[]` for the list of `file:line` matches of `/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/`.
- [ ] **Step 2: Write the reduced-motion spec `agenda-motion.spec.ts`** (`test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })`). Review Focus 4:
  - parent: like i1, and `like-count` is "10";
  - toggle the sort chip; the order is `['i2','i4','i1','i3']`;
  - click `#topic-input`; "שליחה" is visible;
  - scroll 2000; "כתיבת נושא" is visible;
  - every `topic-card` has computed `opacity` "1".
  - admin (`loginAsAdminCookie`): click "בטיפול" on i1; `undo-bar` is visible; its computed `opacity` is "1".
- [ ] **Step 3: Add a narrow-screen test to `agenda-layout.spec.ts`** (Review Focus 1):
  - `'no horizontal scroll at 320px in russian, parent and admin'`.
  - `setViewportSize({ width: 320, height: 700 })`, `/ru/...`.
  - `document.documentElement.scrollWidth <= document.documentElement.clientWidth`.
  - Repeat with the admin cookie after clicking `replyButton` on i1, so the composer is open.
- [ ] **Step 4: Run them.** `npx playwright test tests/unit/meetings/tokens.spec.ts tests/e2e/meetings/agenda-motion.spec.ts tests/e2e/meetings/agenda-layout.spec.ts --project=chromium`. Expected: PASS. If the guard lists files, replace each hex with its `ag` token and run again.
- [ ] **Step 5: Visual check against the mockup.**
  - Screenshot at 390×844 in he and ru: parent, parent scrolled, admin, the admin reply composer, and closed.
  - Use `/private/tmp/claude-501/-Users-michaelmishayev-Desktop-Projects-beeriManager/0c6707d9-9db1-4a5b-a5dc-4b193602240b/scratchpad/shoot.mjs` (a stubbed GET; extend its flags if needed).
  - Compare each screenshot with `redesign-v1.html`: spacing, radii, colours, which side the vote box is on, and the compact bar. Fix any drift and screenshot again.
- [ ] **Step 6: Update `docs/features/meetings/README.md`.** Add a "UI (redesign 2026-11-29)" section covering:
  - the token table;
  - the primitives and where they live;
  - the motion table;
  - the kept-visible rule for admin status changes under a filter;
  - "the date never locks the page".
- [ ] **Step 7: Full verification.**
  - Run `npx playwright test tests/unit/meetings/ tests/e2e/meetings/ --project=chromium && npm run type-check && npm run lint`.
  - Expected: everything passes, with no lint errors in the touched files. Paste the summary lines into the final report.
- [ ] **Step 8: Show the user.**
  - Run `open "http://localhost:4500/he/meetings/9ff800db-cff8-4adf-8f0e-a62c60b5828b"`. It's a real meeting, closed, with 2 topics.
  - Tell the user that no open meeting exists in the database, so the open-state screenshots came from stubbed data.
- [ ] **Step 9: Checkpoint (no commit).** List the changed files for the user, separating them from the other session's three uncommitted files.
