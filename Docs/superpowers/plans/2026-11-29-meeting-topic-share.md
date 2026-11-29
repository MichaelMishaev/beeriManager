# Meeting Topic Share Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every topic card on the meeting page has a share icon that sends a WhatsApp link to that topic.

**Architecture:** Pure URL helpers in `src/lib/meetings/agenda.ts`, one `ShareTopicButton` component used by both card views, and one `useLinkedTopic` hook that reads `?topic=` and scrolls to the card once. No API or database change.

**Tech Stack:** Next.js App Router, TypeScript strict, next-intl, Tailwind, lucide-react, Playwright.

**Spec:** `Docs/superpowers/specs/2026-11-29-meeting-topic-share-design.md`

## Global Constraints

- Start only after the public admin replies work is committed (`git status --short` shows none of its files). Re-read `TopicCard.tsx`, `MeetingAgendaPage.tsx` and both message files first: they will have changed.
- Commit only when the user asks. Stage explicit paths, never `git add .` / `-A`.
- Local dev uses the production database: e2e tests use `stubAgendaApi` only.
- No hard-coded UI text; every key goes into `messages/he.json` and `messages/ru.json`.
- Touch target at least 44px; logical (RTL-safe) spacing classes.
- Link format: meeting URL for the current locale plus `?topic=<ideaId>`; other query and hash dropped.

## Review Focus

- Meeting-level share/copy after opening a topic link: sends the plain meeting URL (Task 2).
- 15-second refresh after the reader scrolled away: no second scroll (Task 2).
- Unknown or malformed `topic` value: normal list, no error (Task 2).
- Topic titles with `&`, `#`, `?` or line breaks: the WhatsApp text arrives whole (Task 1).
- Closed meeting and `decided` topic: share still works (Task 1).

---

### Task 1: Share icon on every card

**Files:**
- Modify: `src/lib/meetings/agenda.ts`
- Create: `src/components/features/meetings/agenda/ShareTopicButton.tsx`
- Modify: `src/components/features/meetings/agenda/TopicCard.tsx`
- Modify: `messages/he.json`, `messages/ru.json` (`meetingAgenda.share`)
- Test: `tests/unit/meetings/share.spec.ts` (new), `tests/unit/meetings/i18n-keys.spec.ts`, `tests/e2e/meetings/agenda-share.spec.ts` (new)

**Interfaces:**
- Produces in `agenda.ts`: `TOPIC_PARAM = 'topic'`; `meetingUrl(href: string): string` (origin + pathname); `topicUrl(href: string, ideaId: string): string`.
- Produces: `ShareTopicButton({ ideaId, title }: { ideaId: string; title: string })`, `data-testid="share-topic"`.

- [ ] **Step 1: Write the failing unit test** (`share.spec.ts`)

```ts
const HREF = 'https://beeri.online/he/meetings/abc?topic=old&utm=1#x'
test('meetingUrl drops query and hash', () => {
  expect(meetingUrl(HREF)).toBe('https://beeri.online/he/meetings/abc')
})
test('topicUrl sets only the topic', () => {
  expect(topicUrl(HREF, 'new')).toBe('https://beeri.online/he/meetings/abc?topic=new')
})
```

Add `'share.topicText', 'share.topicAria'` to `AGENDA_KEYS` in `i18n-keys.spec.ts`.

- [ ] **Step 2: Write the failing e2e test** (`agenda-share.spec.ts`)

Same setup as `agenda-parent.spec.ts` (390x844, `serviceWorkers: 'block'`, `stubAgendaApi`, clock at `NOW`). Before `goto`, `addInitScript` replaces `window.open` with a recorder that pushes the URL to `window.__opened`. Tests:

  - `every card has a share button`: `share-topic` count equals `topic-card` count; each box is at least 44x44.
  - `share sends the title and topic link`: first set idea `i4` (decided) title to `'test-א & ב # ג?\nשורה'`, meeting `{ is_open: false, status: 'closed' }`; click its button; `new URL(opened).origin` is `https://wa.me`; `searchParams.get('text')` equals ``נושא לפגישת ועד ההורים: ״${title}״\nhttp://localhost:4500/he/meetings/${MEETING_ID}?topic=i4``.
  - `admin cards can share too`: after `loginAsAdminCookie`, same count assertion.

- [ ] **Step 3: Run both and verify they fail**

Run: `npx playwright test tests/unit/meetings/share.spec.ts tests/unit/meetings/i18n-keys.spec.ts tests/e2e/meetings/agenda-share.spec.ts --project=chromium`
Expected: FAIL (missing exports, keys and buttons)

- [ ] **Step 4: Implement**

- The two helpers in `agenda.ts`.
- Keys: `share.topicText` = he `נושא לפגישת ועד ההורים: ״{title}״`, ru `Тема для встречи родительского комитета: «{title}»`; `share.topicAria` = he `שיתוף הנושא בוואטסאפ: {title}`, ru `Поделиться темой в WhatsApp: {title}`.
- `ShareTopicButton`: opens `https://wa.me/?text=` + `encodeURIComponent(`${t('share.topicText', { title })}\n${topicUrl(window.location.href, ideaId)}`)` with `'_blank', 'noopener,noreferrer'`. `Share2` icon, `h-11 w-11`, `aria-label` = `share.topicAria`, same gray and focus ring as the unpressed like button.
- `TopicCard`: parent view, right after the like button (status chip keeps `ms-auto`); admin view, in the meta row beside the like chip, grouped so the byline still truncates.

- [ ] **Step 5: Run the Step 3 command, expect PASS**

---

### Task 2: Open a topic link

**Files:**
- Create: `src/components/features/meetings/agenda/useLinkedTopic.ts`
- Modify: `src/components/features/meetings/MeetingAgendaPage.tsx`
- Modify: `Docs/features/meetings/README.md` (neither `features.json` nor `Docs/features/features.json` exists, so there is no entry to update)
- Test: `tests/e2e/meetings/agenda-share.spec.ts`

**Interfaces:**
- Consumes: `TOPIC_PARAM`, `meetingUrl` from Task 1.
- Produces: `useLinkedTopic(ideas: MeetingIdea[]): string | null` (the linked idea id once it exists in the list).

- [ ] **Step 1: Write the failing tests**

Use a stub with 12 extra `pending` ideas older than the defaults, so the oldest card (`target`) starts off screen.

  - `topic link scrolls to and highlights the topic` (parent and admin): `?topic=<target>` → target `toBeInViewport()` and `border-top-width` is `2px`.
  - `refresh does not scroll again`: after arrival, `window.scrollTo(0, 0)`, advance the clock 16000 ms, wait for a second GET, expect `scrollY` 0.
  - `unknown topic shows the normal list`: for `?topic=nope` and `?topic=%22%5D` → cards visible, `scrollY` 0, no page error.
  - `meeting share drops the topic`: opened with `?topic=i1`, click the header button `שיתוף בוואטסאפ`; the sent text ends with `/he/meetings/${MEETING_ID}`. Admin: same for `שליחת הקישור בוואטסאפ`.

- [ ] **Step 2: Run and verify they fail**

Run: `npx playwright test tests/e2e/meetings/agenda-share.spec.ts --project=chromium`

- [ ] **Step 3: Implement**

- Hook: read `window.location.search` in an effect (no `useSearchParams`, so no Suspense boundary). Match the value against `ideas` before using it in a selector. A ref makes `scrollIntoView({ block: 'center' })` run once.
- Page: pass `isFresh={idea.id === agenda.freshId || idea.id === linkedId}` in both views; use `meetingUrl(window.location.href)` in `share()` and in the `AdminShareBar` `url` prop.
- Docs: describe the per-topic share icon and `?topic=` link.

- [ ] **Step 4: Verify**

Run: `npx playwright test tests/unit/meetings/ tests/e2e/meetings/ --project=chromium && npm run type-check && npm run lint`
Expected: all pass. Then look at both views at 375px in `he` and `ru`.
