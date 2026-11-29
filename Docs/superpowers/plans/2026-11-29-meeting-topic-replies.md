# Meeting Topics — Public Admin Reply (social style) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. **User override:** run tasks in **parallel waves** of fresh **Sonnet** implementers with **disjoint files**. **Opus** reviews every task and the whole change. Implementers do **not** commit; the controller commits each task after its review.

**Goal:** The admin can post one public reply per topic, shown under the topic like a social-network reply. Parents see it; the admin can write, edit and delete it on the same page.

**Architecture:**
- Two nullable columns on `meeting_ideas`.
- The existing admin-only `PATCH /api/meetings/[id]/ideas/[ideaId]` also accepts `response_text`.
- Two new display/composer components are rendered by `TopicCard`.
- Open-composer state lives in `useAdminControls`; saving lives in `useAgenda`.

**Tech Stack:** Next.js 14 App Router, TypeScript strict, Supabase (service role in API routes), next-intl (he/ru), Tailwind, zod, shadcn `@/hooks/use-toast`, Playwright.

**Spec:** `Docs/superpowers/specs/2026-11-29-meeting-topic-responses-design.md` (approved). **Mock:** https://claude.ai/artifact/YbegwGK27ywcx7pC9ftz7W#artboard-OnePageFeedback. Mock source: `/private/tmp/claude-501/-Users-michaelmishayev-Desktop-Projects-beeriManager/9b454c4c-d452-41d2-9d3e-7950684c5ab1/scratchpad/canvas/project/OnePageFeedback.dc.html`.

## Global Constraints

- **Reply rules:**
  - One reply per topic, at most **500** characters after trim.
  - Public to everyone with the link. Parents can't reply.
  - The author is shown as **ועד ההורים** plus the badge **מנהל**.
- **Reply look** (matches the mock):
  - Indented under the topic, joined by a thin grey thread line (`#D0DAE0`).
  - A 32 px round avatar, `#003153`, with a white "ו".
  - A bubble in `#F0F3F5`, radius 16, with a 4 px corner toward the avatar.
  - Bold author, then a pill badge (`#003153` background, white text), then the text with `white-space: pre-wrap; overflow-wrap: anywhere`.
  - The text inside `<bdi>`.
  - Grey meta text under the bubble: `reply.repliedAt`.
- **Admin actions:**
  - **השב** (`reply.replyButton`), with a reply-arrow icon, sits on the meta row. It shows only when there's no reply and no composer open.
  - The composer is a rounded 17 px textarea (maxLength **500**), with a round 46 px send button `aria-label={reply.send}`.
  - Under the composer: the public note plus a **ביטול** button. A counter appears at **≤60** characters left.
  - Under a reply: **עריכה · מחיקה** links, each with a ≥44 px tap area. Delete confirms inline (`reply.deleteConfirm`). Never use the browser `confirm()`.
  - Only one composer is open at a time.
- **Nudge:** changing a topic to `decided` (טופל) when it has no reply opens its composer with `reply.nudgePlaceholder`. It is optional.
- **Toasts** (shadcn `toast` from `@/hooks/use-toast`):
  - `reply.saved` on save, `reply.deleted` on delete.
  - `reply.saveError` on failure; the composer stays open with its text.
- **Text:** no hard-coded UI text. Every string goes in `messages/he.json` **and** `messages/ru.json`. Hebrew is RTL, Russian LTR. Never use `<header>`, `<nav>` or `<footer>` on the public page.
- **Mobile:** targets ≥44 px, inputs ≥16 px, baseline 390×844.
- **API routes:**
  - Export `dynamic='force-dynamic'`, `revalidate=0`, `fetchCache='force-no-store'`.
  - Shape: `{success:true,data}` / `{success:false,error:<Hebrew>,code}`.
  - Use only `createClient` from `@/lib/supabase/server`.
- **Production database:** local dev points at production.
  - Never call write APIs or Supabase from tests or manual checks; e2e tests stub with `page.route`.
  - Never set `ALLOW_PROD_WRITE_TESTS`.
  - Never run SQL. The controller applies the migration.
- **Running tests:**
  - The dev server is already on :4500 (the user's). Don't start or kill it.
  - Run Playwright with `--project=chromium --reporter=list --workers=1`; parallel compiles on the dev server time out.
  - Folder paths end with a slash.
- **Parallel work:**
  - Edit ONLY your task's files.
  - `npm run type-check` can show errors in another agent's in-progress files; fix only errors in yours, and report the others.
  - Do NOT commit, stage or push; the controller does.

## Review Focus

1. **Whitespace-only reply** (`"   "`): blocked client-side with `reply.required`, and no PATCH is sent. On the server, `""` after trim means "clear". Tests: Task 1 `ideaAdminUpdateSchema maps blank reply to null`; Task 3 `whitespace reply is blocked and sends nothing`.
2. **A 500-character reply with no spaces** wraps inside the bubble at 390 px with no horizontal scroll, and 501 characters is rejected (400). Tests: Task 1 `ideaAdminUpdateSchema rejects 501 chars`; Task 3 `long reply wraps without horizontal scroll`.
3. **The 15 s poll arrives while the admin is typing:** the draft is kept. Test: Task 3 `draft survives a poll`.
4. **Save fails:** the composer stays open with the text, and `reply.saveError` is shown. Test: Task 3 `failed save keeps the text`.
5. **Line breaks and mixed-script text** keep their order and direction (`pre-wrap` + `<bdi>`). Test: Task 3 `reply keeps line breaks`.

---

## Wave 1 (parallel): Tasks 1 and 2

### Task 1: Data, schema, PATCH route, fixtures

**Files:**
- Create:
  - `supabase/migrations/20261129100000_meeting_idea_replies.sql`
  - `tests/unit/meetings/reply.spec.ts`
  - `tests/api/meetings-replies.spec.ts`
- Modify:
  - `src/types/index.ts` (`MeetingIdea`)
  - `src/lib/meetings/agenda.ts`
  - `src/app/api/meetings/[id]/ideas/[ideaId]/route.ts` (PATCH only; leave DELETE as it is)
  - `tests/e2e/meetings/fixtures.ts`

**Interfaces (produced):**
- **Type:** `MeetingIdea` gains `response_text?: string | null` and `responded_at?: string | null`.
- **`agenda.ts`:**
  ```ts
  export const REPLY_MAX_LENGTH = 500, REPLY_COUNTER_THRESHOLD = 60
  export const ideaAdminUpdateSchema  // z.object({ discussion_status?: DiscussionStatus enum, response_text?: string|null })
  //   response_text: trimmed; '' → null; max 500 → message 'reply_too_long'; refine at least one field → 'nothing_to_update'
  export type IdeaAdminUpdate = z.infer<typeof ideaAdminUpdateSchema>
  ```
- **PATCH** with body `IdeaAdminUpdate`:
  - If `response_text` is present: write it, and set `responded_at` to `new Date().toISOString()`, or to `null` when the text is null.
  - Returns 200 `{ success: true, data: <updated row> }`.
  - Errors:

    | Case | Status | `code` |
    |---|---|---|
    | Not admin | 401 | `unauthorized` |
    | Bad body | 400 | `validation` |
    | No row (PostgREST `PGRST116`) | 404 | `not_found` |
    | Other | 500 | `server` |

  - Add the dynamic exports.
- **Fixtures:**
  - `idea()` gains optional `response_text` / `responded_at` arguments, defaulting to `null`.
  - `buildIdeas()`:
    - i2 has `response_text: 'הועבר לאב הבית, מחכים להצעת מחיר. נעדכן עד 10.12.'`, `responded_at: '2026-11-28T12:00:00Z'`.
    - i4 has `response_text: 'ההנהלה תעביר הנחיה לצוות: עד שעה אחת של שיעורי בית בסופ״ש.'`, `responded_at: '2026-11-25T12:00:00Z'`.
  - The PATCH stub merges **only the fields present** in the body. If `response_text` is present, it also sets `responded_at` (NOW, or null) and returns the merged idea.

**Migration (exact):**
```sql
BEGIN;
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS response_text TEXT NULL;
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ NULL;
ALTER TABLE public.meeting_ideas DROP CONSTRAINT IF EXISTS meeting_ideas_response_text_len;
ALTER TABLE public.meeting_ideas ADD CONSTRAINT meeting_ideas_response_text_len
  CHECK (response_text IS NULL OR char_length(response_text) BETWEEN 1 AND 500);
COMMIT;
```

- [ ] **Step 1: Write the unit tests** (`reply.spec.ts`, Playwright runner, no page):
  - `ideaAdminUpdateSchema accepts status only`
  - `accepts reply only, trimmed`: `'  שלום  '` → `'שלום'`
  - `ideaAdminUpdateSchema maps blank reply to null`: `'   '` → `null`, and `null` → `null`
  - `ideaAdminUpdateSchema rejects 501 chars`: 500 passes, 501 fails with `reply_too_long`
  - `rejects an empty body` with `nothing_to_update`

  Run them and confirm RED.
- [ ] **Step 2: Implement** the type, the schema, the route, the fixtures and the migration file. Run the unit tests (GREEN).
- [ ] **Step 3: Write `tests/api/meetings-replies.spec.ts`**, gated and never run by you.
  - Copy the gate, cleanup and chromium-only pattern from `tests/api/meetings-likes.spec.ts`: a pre-generated meeting id, delete by exact id first in `afterAll`, `loadEnvConfig(cwd, true)`.
  - Tests:
    - `admin reply sets text and responded_at`
    - `null clears both`
    - `non-admin PATCH is 401`
    - `501 chars is 400 validation`
    - `status-only PATCH leaves the reply untouched`
  - Confirm it shows 5 skipped without the env var.
- [ ] **Step 4: Verify.** The existing `tests/e2e/meetings/` still pass (fixtures changed), `npm run type-check` has no errors in your files, and `npm run lint` shows 0 errors.

### Task 2: Translations

**Files:**
- Modify: `messages/he.json`, `messages/ru.json`
- Modify: `tests/unit/meetings/i18n-keys.spec.ts` (add the new keys to its pinned list)

**Interfaces (produced):** keys under `meetingAgenda.reply.*`, plus `admin.records.meetings.detail.replyLabel` and `admin.records.meetings.detail.pdf.reply`.

| key | he | ru |
|---|---|---|
| marker | תגובה | Ответ |
| author | ועד ההורים | Родительский комитет |
| adminBadge | מנהל | админ |
| repliedAt | השיב · {when} | Ответил · {when} |
| replyButton | השב | Ответить |
| placeholder | כתבו תגובה להורים… | Напишите ответ родителям… |
| nudgePlaceholder | כתבו להורים מה הוחלט… | Напишите родителям, что решили… |
| inputLabel | תגובה להורים | Ответ родителям |
| send | שליחת תגובה | Отправить ответ |
| sending | שולח… | Отправка… |
| publicNote | התגובה גלויה לכל מי שיש לו את הקישור | Ответ видят все, у кого есть ссылка |
| cancel | ביטול | Отмена |
| edit | עריכה | Изменить |
| delete | מחיקה | Удалить |
| deleteConfirm | למחוק את התגובה? | Удалить ответ? |
| required | צריך לכתוב תגובה לפני השליחה | Сначала напишите ответ |
| charsLeft | {count, plural, one {נשאר תו אחד} other {נשארו # תווים}} | {count, plural, one {Остался # символ} few {Осталось # символа} many {Осталось # символов} other {Осталось # символа}} |
| limitReached | הגעת ל-500 תווים | Достигнут предел в 500 символов |
| saved | התגובה פורסמה | Ответ опубликован |
| deleted | התגובה נמחקה | Ответ удалён |
| saveError | לא הצלחנו לשמור את התגובה | Не удалось сохранить ответ |
| (admin detail) replyLabel | תגובת הוועד | Ответ комитета |
| (admin detail) pdf.reply | תגובת הוועד | Ответ комитета |

- [ ] **Step 1:** add the keys to the pinned list in the test, and assert `reply.author` and `reply.repliedAt` exactly in both languages. Run it and confirm RED.
- [ ] **Step 2:** edit the JSON with a script that preserves formatting. The files keep `⁨`/`⁩` escaped. Run it and confirm GREEN.

---

## Wave 2 (parallel, after Wave 1 is committed): Tasks 3 and 4

### Task 3: Public page — reply display, composer, nudge

**Files:**
- Create:
  - `src/components/features/meetings/agenda/ReplyThread.tsx`
  - `src/components/features/meetings/agenda/ReplyComposer.tsx`
  - `tests/e2e/meetings/agenda-replies.spec.ts`
- Modify:
  - `agenda/TopicCard.tsx`
  - `agenda/api.ts`
  - `agenda/useAgenda.ts`
  - `agenda/useAdminControls.ts`
  - `src/components/features/meetings/MeetingAgendaPage.tsx`

**Interfaces:**
- **Consumes:** Task 1 (`MeetingIdea.response_text`/`responded_at`, `REPLY_MAX_LENGTH`, `REPLY_COUNTER_THRESHOLD`, the PATCH contract, the fixtures) and Task 2 (`meetingAgenda.reply.*`).
- **Produces:**
  ```ts
  // api.ts
  export function patchReply(meetingId: string, ideaId: string, responseText: string | null): Promise<MeetingIdea>
  // useAgenda: returns also
  saveReply(ideaId: string, text: string | null): Promise<boolean>  // true on success; replaces the idea with the server row; toasts saved/deleted/saveError
  // useAdminControls: returns also
  replyingId: string | null; replyNudge: boolean; openReply(ideaId: string, nudge?: boolean): void; closeReply(): void
  // changeStatus(id, 'decided') on an idea without response_text → openReply(id, true)
  // ReplyThread.tsx
  export function ReplyThread(props: { text: string; respondedAt: string | null; actions?: { onEdit(): void; onDelete(): Promise<void> | void } }): JSX.Element
  // ReplyComposer.tsx
  export function ReplyComposer(props: { initialText: string; nudge: boolean; onSend(text: string): Promise<boolean>; onCancel(): void }): JSX.Element
  ```
- **TopicCard placement:**
  - Parent mode renders `ReplyThread` (with no actions) when `response_text` is set.
  - Admin mode renders, between the meta row and the status segments, one of:
    - the השב button;
    - `ReplyThread` with actions;
    - `ReplyComposer` (when `replyingId === idea.id`).
  - Delete confirmation is inline inside `ReplyThread`. Delete calls `saveReply(id, null)`.
- **Draft:** the draft text is `ReplyComposer` local state, initialised once from `initialText`, so polls never overwrite it.
- **Dates:** `responded_at` is formatted like the card's date (`HH:mm` today, otherwise `d MMM`, he/ru locale).

- [ ] **Step 1: Write `agenda-replies.spec.ts`** (390×844; copy the setup from `agenda-admin.spec.ts` and `agenda-parent.spec.ts`: service-worker block, `mode:'default'`, `stubAgendaApi`, `loginAsAdminCookie` for admin). Confirm RED.
  - Parent tests:
    - `parent sees the reply thread`: i2 shows `ועד ההורים`, `מנהל`, its text and `השיב ·`; i1 has no thread.
    - `parent has no reply actions`: no `השב`, `עריכה` or `מחיקה`.
    - `reply keeps line breaks`: a stub reply `'שורה 1\nשורה 2'` renders on two lines (computed `white-space: pre-wrap`), and the text node sits in a `<bdi>`.
    - `long reply wraps without horizontal scroll`: 500 characters with no spaces → `scrollWidth <= 390`.
    - `russian reply copy`: `/ru` shows `Родительский комитет` and `Ответил ·`.
  - Admin tests:
    - `admin replies from השב`: click השב on i1, type, send → one PATCH `{ response_text: '<text>' }` → the thread shows, plus the toast `התגובה פורסמה`.
    - `whitespace reply is blocked and sends nothing`: shows `צריך לכתוב תגובה לפני השליחה`, with 0 PATCH requests.
    - `admin edits a reply`: עריכה on i2 → the composer is prefilled → change → PATCH with the new text.
    - `admin deletes a reply after confirming`: מחיקה → `למחוק את התגובה?` → מחיקה → PATCH `{ response_text: null }` → the thread is gone, plus the toast `התגובה נמחקה`.
    - `marking טופל without a reply opens the composer with the nudge`: the placeholder is `כתבו להורים מה הוחלט…`.
    - `draft survives a poll`: type, `runFor(15000)`, the text is still in the field.
    - `failed save keeps the text`: `patchStatus: 500` → the text remains and `לא הצלחנו לשמור את התגובה` shows.
    - `only one composer at a time`.
- [ ] **Step 2: Implement** per Interfaces and the mock. Run the spec plus all of `tests/e2e/meetings/` (GREEN), then type-check and lint.

### Task 4: Admin meeting page — reply shown and in the PDF, plus docs

**Files:**
- Modify:
  - `src/app/[locale]/(admin)/admin/meetings/[id]/page.tsx`
  - `tests/e2e/meetings/admin-detail.spec.ts`
  - `Docs/features/meetings/README.md` (add a "Replies" section: behaviour, the API field, the columns, the tests)

**Interfaces:**
- **Consumes:** `MeetingIdea.response_text`, and `t('replyLabel')` / `t('pdf.reply')` under `admin.records.meetings.detail`.
- **On the page:** under each idea with a reply, show a read-only line, `תגובת הוועד:` plus the text (wrapping, `<bdi>`).
- **In the PDF:** the hidden table gains a `pdf.reply` column (`-` when empty).

- [ ] **Step 1: Write the tests:**
  - `detail page shows the committee reply`: i2's text is visible next to `תגובת הוועד`.
  - `pdf table has the reply column`: the header contains `תגובת הוועד`, and i2's row contains its reply.

  Confirm RED.
- [ ] **Step 2: Implement.** Keep delete, status and PDF export behaviour unchanged. Run all of `tests/e2e/meetings/` (GREEN), then type-check and lint. Update the README.

---

## Wave 3 (controller only)

- **Step 1: Opus final review** of the whole change since the last pushed commit; one fix wave if needed.
- **Step 2: Production migration:**
  - Read-only snapshot of `meetings` and `meeting_ideas` → `backups/supabase/`.
  - A pre-check query.
  - Apply `20261129100000_meeting_idea_replies.sql` through the Supabase Management API.
  - A post-check: both columns exist, the constraint exists, and row counts are unchanged.
- **Step 3:** run the gated `tests/api/meetings-replies.spec.ts` (5 passed), then confirm no `test-` meetings are left.
- **Step 4:** a full verification run, then push to `main`.
  - Watch the deploy: the live GET returns `response_text`.
  - Take read-only phone screenshots.
