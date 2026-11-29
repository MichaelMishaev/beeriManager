# Meeting Topics — Mobile Page with "גם לי חשוב" Likes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Implementer subagents run on the **Fable** model (user request).

**Goal:** Turn the existing public meeting agenda page into the approved mobile-first "topics for the management" page: two required fields, admin-only status (חדש / בטיפול / טופל), and one "גם לי חשוב" like per device, ranked for the admin.

**Architecture:**
- Extend the existing `/[locale]/meetings/[id]` page and `/api/meetings/[id]/ideas` routes.
- Likes live in a new `meeting_idea_likes` table, with a denormalized `meeting_ideas.likes_count` kept by a trigger.
- Device identity is an anonymous HttpOnly cookie `beeri_voter`.
- Shared pure logic (validation, sorting, like merge) sits in `src/lib/meetings/agenda.ts`, so client and server agree.
- The public page is split into small components under `src/components/features/meetings/agenda/`.

**Tech Stack:** Next.js 14 App Router, TypeScript strict, Supabase (service role in API routes), next-intl (he/ru), Tailwind, zod, sonner, Playwright (also used as the runner for pure-function tests).

**Spec:** `Docs/superpowers/specs/2026-11-29-meeting-topics-mobile-design.md` (approved 2026-11-29, decisions D1–D6 resolved in §8). **Mock:** https://claude.ai/artifact/YbegwGK27ywcx7pC9ftz7W#artboard-OnePageMobile

## Global Constraints

- **Required fields:**
  - `submitter_name`, trimmed, 1–100 characters.
  - `title` (the topic), trimmed, 2–200 characters.
  - The name is always stored; `is_anonymous` is always `false`.
- **Statuses:**
  - Stored values stay `pending` / `discussed` / `decided`.
  - Labels everywhere: **he** חדש / בטיפול / טופל, **ru** Новая / В работе / Решена.
  - Legend meanings: he התקבל / הוועד מטפל / נסגר.
- **Copy:**
  - Page copy is neutral (D6); the meeting **title** carries the context.
  - No hard-coded UI text. Every string goes in `messages/he.json` **and** `messages/ru.json`.
  - Hebrew is RTL, Russian is LTR.
- **Sorting:**
  - Parent default `new` (newest first). Admin default `top` (likes desc, ties newest first).
  - A parent's own like never re-sorts the list. Re-sort only on poll, sort change, or own submit.
  - After a successful submit, the parent sort switches to `new`.
- **Likes:**
  - One per device: cookie `beeri_voter` plus a unique key on `(idea_id, voter_key)`. A like can be taken back.
  - The admin can't like: the API returns 403, and the admin UI shows a count chip only.
  - Likes are frozen when the idea is `decided` or the meeting is closed (`!is_open || status !== 'open'`).
  - Limit: 30 like changes per minute per voter key.
- **Timings:**

  | Setting | Value |
  |---|---|
  | Poll | 15000 ms |
  | Like debounce | 400 ms |
  | Undo bar | 5000 ms |
  | Floating pill appears after scrolling | 260 px |
  | Character counter appears at ≤40 left | |
  | Remembered own idea IDs | max 200 |
- **Mobile:**
  - Baseline 375–390px width.
  - Every tappable control is ≥44px tall; text inputs use ≥16px font (17px in the mock).
  - Name input: `autoComplete="name"`, `enterKeyHint="next"`. Topic textarea: `enterKeyHint="send"`, `maxLength={200}`; Enter (without Shift) submits.
  - Card text uses `overflow-wrap: anywhere` (Tailwind `[overflow-wrap:anywhere]`).
- **Do not use the `<header>`, `<nav>` or `<footer>` elements on the public page.** `src/app/[locale]/meetings/layout.tsx` hides every one of them with `display:none !important`. Use `<div role="banner">`.
- **API routes:**
  - Export `dynamic = 'force-dynamic'`, `revalidate = 0`, `fetchCache = 'force-no-store'`.
  - Response shape: `{ success: true, data }`, or `{ success: false, error: <Hebrew string>, code: <ErrorCode> }`.
  - Only `createClient` from `@/lib/supabase/server`.
- **Production DB safety:**
  - Local dev uses the production database.
  - Automated tests must stub the network (`page.route`). The only exception is Task 10, gated by `ALLOW_PROD_WRITE_TESTS=1` plus the user's OK.
  - The migration is additive.
  - Never call collection-level DELETE routes. Delete only by exact ID.
- **Verification:**
  - Always run Playwright with `--project=chromium` and a trailing slash on folder paths.
  - E2E needs `npm run dev` running on port 4500.
  - `npm run type-check` and `npm run lint` must pass after every task.
- **Git:**
  - Work on branch `feat/meeting-topics-likes`.
  - Commit only if the user has OK'd commits for this run.
  - Stage explicit paths only (never `git add .` or `-A`). Never push.
  - Commit trailer: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. **Whitespace-only name or topic** (`"   "`) counts as empty. The field error shows, nothing is sent, and the server rejects it too. Tests: `topicSubmissionSchema trims and rejects blanks` (Task 1) and `whitespace-only fields count as empty` (Task 6).
2. **A 200-character topic with no spaces** (or a long URL) wraps inside the card at 390px, with no horizontal scroll. Test: `long unbroken topic wraps without horizontal scroll` (Task 6).
3. **A rapid double-tap on "גם לי חשוב"** ends in the state the user sees, sends at most one request, and the count is never off by 2. Test: `double tap on like ends unchanged and sends nothing` (Task 6).
4. **Blocked browser storage** (iOS private mode: `localStorage.setItem` throws). Sending still works; the name just isn't remembered. Test: `storage errors do not block sending` (Task 6).
5. **A failed POST** (500 or offline) keeps the typed topic, shows an error, and adds no ghost card. Test: `failed send keeps the text and adds no card` (Task 6).

---

### Task 1: Shared agenda logic and types

**Files:**
- Modify: `src/types/index.ts:631-652` (`MeetingIdea`)
- Create: `src/lib/meetings/agenda.ts`
- Test: `tests/unit/meetings/agenda.spec.ts`

**Interfaces:**
- Produces (in `src/types/index.ts`):
  - `export type DiscussionStatus = 'pending' | 'discussed' | 'decided'`
  - `MeetingIdea` gains `likes_count: number` and `liked_by_me?: boolean`, and `discussion_status: DiscussionStatus`.
- Produces (in `src/lib/meetings/agenda.ts`):
  ```ts
  export const TOPIC_MIN_LENGTH = 2, TOPIC_MAX_LENGTH = 200, NAME_MAX_LENGTH = 100
  export const COUNTER_THRESHOLD = 40, POLL_INTERVAL_MS = 15000, LIKE_DEBOUNCE_MS = 400, UNDO_MS = 5000, JUMP_SCROLL_PX = 260
  export type AgendaSort = 'new' | 'top'
  export type AgendaErrorCode = 'validation' | 'not_found' | 'meeting_closed' | 'idea_closed' | 'admin_cannot_like' | 'rate_limited' | 'server'
  export const topicSubmissionSchema  // z.object({ submitter_name, title, submission_locale: z.enum(['he','ru']).default('he') })
  export type TopicSubmission = z.infer<typeof topicSubmissionSchema>
  export function isMeetingOpen(m: Pick<Meeting, 'is_open' | 'status'>): boolean
  export function canLike(idea: Pick<MeetingIdea, 'discussion_status'>, m: Pick<Meeting, 'is_open' | 'status'>): boolean
  export function sortIdeas<T extends Pick<MeetingIdea, 'likes_count' | 'created_at'>>(ideas: readonly T[], sort: AgendaSort): T[]
  export function applyOrder<T extends { id: string }>(items: readonly T[], order: readonly string[]): T[]
  export function toggleLikeLocally<T extends Pick<MeetingIdea, 'likes_count' | 'liked_by_me'>>(idea: T): T
  export function mergePolledIdeas(polled: readonly MeetingIdea[], local: readonly MeetingIdea[], pendingLikeIds: ReadonlySet<string>): MeetingIdea[]
  ```
  - Schema messages are codes: `'name_required' | 'name_too_long' | 'topic_too_short' | 'topic_too_long'`.

- [ ] **Step 0: Create the branch**: `git checkout -b feat/meeting-topics-likes`. Expected: `Switched to a new branch`.
- [ ] **Step 1: Write the failing tests** in `tests/unit/meetings/agenda.spec.ts`. Use Playwright's `test`/`expect` with no `page`, and imports through `@/` (tsconfig paths).
  ```ts
  test('topicSubmissionSchema trims and rejects blanks', () => {
    expect(topicSubmissionSchema.safeParse({ submitter_name: '   ', title: 'נושא' }).success).toBe(false)
    expect(topicSubmissionSchema.safeParse({ submitter_name: 'דנה', title: '  א ' }).success).toBe(false) // 1 char after trim
    const ok = topicSubmissionSchema.parse({ submitter_name: '  דנה לוי ', title: '  מזגנים  ' })
    expect(ok).toEqual({ submitter_name: 'דנה לוי', title: 'מזגנים', submission_locale: 'he' })
    expect(topicSubmissionSchema.safeParse({ submitter_name: 'x'.repeat(101), title: 'ok' }).success).toBe(false)
    expect(topicSubmissionSchema.safeParse({ submitter_name: 'דנה', title: 'x'.repeat(201) }).success).toBe(false)
  })
  test('sortIdeas new = created_at desc; top = likes desc then newest', () => { /* ideas a(likes 5, 2026-11-20), b(likes 9, 2026-11-21), c(likes 9, 2026-11-25) → new: c,b,a ; top: c,b,a ; input array not mutated */ })
  test('applyOrder keeps snapshot order and puts unknown ids first', () => { /* items x,y,z ; order [z,x] → [y,z,x] */ })
  test('canLike is false for decided ideas and closed meetings', () => { /* decided → false; is_open false → false; status 'closed' → false; pending + open → true */ })
  test('toggleLikeLocally flips liked_by_me and adjusts count, never below 0', () => { /* {9,false}→{10,true}; {10,true}→{9,false}; {0,true}→{0,false} */ })
  test('mergePolledIdeas keeps local like state for pending ids only', () => { /* polled i1 {likes 9, liked false}, local i1 {10, true}, pending {i1} → {10,true}; same without pending → {9,false}; new polled ideas are included */ })
  ```
- [ ] **Step 2: Run** `npx playwright test tests/unit/meetings/ --project=chromium`. Expected: FAIL (module `@/lib/meetings/agenda` not found).
- [ ] **Step 3: Implement** the types and `src/lib/meetings/agenda.ts` per Interfaces.
  - All functions are pure and return new arrays/objects.
  - `isMeetingOpen` returns `is_open && status === 'open'`.
  - `toggleLikeLocally` clamps the count at 0.
- [ ] **Step 4: Run** the unit tests, `npm run type-check` and `npm run lint`. Expected: PASS, with no type errors. Existing users of `MeetingIdea` may need `likes_count` added in object literals: fix them.
- [ ] **Step 5: Commit** (if authorized): `git add src/types/index.ts src/lib/meetings/agenda.ts tests/unit/meetings/agenda.spec.ts` with message `feat: shared agenda logic for meeting topics and likes`.

### Task 2: Migration file (written, NOT applied)

**Files:**
- Create: `supabase/migrations/20261129000000_meeting_idea_likes_and_rls.sql`

**Interfaces:**
- Produces:
  - Table `public.meeting_idea_likes(id, idea_id, voter_key, created_at, updated_at, UNIQUE(idea_id, voter_key))`.
  - Column `public.meeting_ideas.likes_count INTEGER NOT NULL DEFAULT 0`.
  - RLS: `meetings` and `meeting_ideas` are readable by anyone and writable by the service role only; `meeting_idea_likes` is service role only.

- [ ] **Step 1: Write the file exactly as below.** It is idempotent and additive; it drops only the permissive policy from `20260517000000`.
  ```sql
  BEGIN;
  CREATE TABLE IF NOT EXISTS public.meeting_idea_likes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idea_id UUID NOT NULL REFERENCES public.meeting_ideas(id) ON DELETE CASCADE,
    voter_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT meeting_idea_likes_unique_voter UNIQUE (idea_id, voter_key)
  );
  CREATE INDEX IF NOT EXISTS idx_meeting_idea_likes_voter ON public.meeting_idea_likes(voter_key);
  ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX IF NOT EXISTS idx_meeting_ideas_likes ON public.meeting_ideas(meeting_id, likes_count DESC);

  CREATE OR REPLACE FUNCTION public.update_meeting_idea_likes_count() RETURNS TRIGGER AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      UPDATE public.meeting_ideas SET likes_count = likes_count + 1 WHERE id = NEW.idea_id; RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
      UPDATE public.meeting_ideas SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.idea_id; RETURN OLD;
    END IF;
    RETURN NULL;
  END; $$ LANGUAGE plpgsql;
  DROP TRIGGER IF EXISTS trigger_update_meeting_idea_likes_count ON public.meeting_idea_likes;
  CREATE TRIGGER trigger_update_meeting_idea_likes_count AFTER INSERT OR DELETE ON public.meeting_idea_likes
    FOR EACH ROW EXECUTE FUNCTION public.update_meeting_idea_likes_count();
  DROP TRIGGER IF EXISTS update_meeting_idea_likes_updated_at ON public.meeting_idea_likes;
  CREATE TRIGGER update_meeting_idea_likes_updated_at BEFORE UPDATE ON public.meeting_idea_likes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

  -- D5: close direct anon writes. App code never reads these tables with the anon key (checked 2026-11-29).
  ALTER TABLE public.meeting_idea_likes ENABLE ROW LEVEL SECURITY;  -- no policies on purpose
  DROP POLICY IF EXISTS "Admins can update idea status" ON public.meeting_ideas;
  ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.meeting_ideas ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Public can read meetings" ON public.meetings;
  CREATE POLICY "Public can read meetings" ON public.meetings FOR SELECT USING (true);
  DROP POLICY IF EXISTS "Public can read meeting ideas" ON public.meeting_ideas;
  CREATE POLICY "Public can read meeting ideas" ON public.meeting_ideas FOR SELECT USING (true);
  COMMIT;
  -- Rollback (manual, only with user OK): DROP TABLE public.meeting_idea_likes; ALTER TABLE public.meeting_ideas DROP COLUMN likes_count;
  --   ALTER TABLE public.meetings DISABLE ROW LEVEL SECURITY; ALTER TABLE public.meeting_ideas DISABLE ROW LEVEL SECURITY;
  ```
- [ ] **Step 2: Verify** with `grep -c "DELETE FROM\|TRUNCATE\|DROP TABLE" supabase/migrations/20261129000000_meeting_idea_likes_and_rls.sql`. Expected: `1`, which is only the commented rollback line. **Do not run the file anywhere.** Task 9 applies it.
- [ ] **Step 3: Commit** (if authorized): `git add supabase/migrations/20261129000000_meeting_idea_likes_and_rls.sql`, message `feat: migration for meeting idea likes and RLS`.

### Task 3: Ideas API — required name, likes in GET, voter cookie helper

**Files:**
- Create: `src/lib/meetings/voter.ts`
- Modify: `src/app/api/meetings/[id]/ideas/route.ts`
- Modify: `Docs/bugs/bugs.md`, appending an entry
- Test: `tests/unit/meetings/voter.spec.ts`

**Interfaces:**
- Consumes: `topicSubmissionSchema`, `isMeetingOpen`, `AgendaErrorCode` (Task 1).
- Produces (in `src/lib/meetings/voter.ts`):
  ```ts
  export const VOTER_COOKIE = 'beeri_voter'
  export function readVoterKey(raw: string | undefined): string | null     // accepts only a v4 UUID
  export function newVoterKey(): string                                     // crypto.randomUUID()
  export function voterCookieOptions(isProduction: boolean): { httpOnly: true; secure: boolean; sameSite: 'lax'; path: '/'; maxAge: 31536000 }
  ```
- Produces:
  - `GET /api/meetings/[id]/ideas` returns `data: { meeting, ideas: MeetingIdea[] }`, where every idea has `likes_count` and `liked_by_me: boolean`. `liked_by_me` is false when there's no valid cookie.
  - `POST` returns `data: { id, created_at }`. Errors: 400 `validation`, 404 `not_found`, 403 `meeting_closed`.

- [ ] **Step 1: Write the failing tests:**
  - `readVoterKey accepts v4 uuid only`: a valid v4 returns the same string; `undefined`, `''`, `'abc'` and a v1 UUID return `null`.
  - `voterCookieOptions secure only in production`: `true` gives `secure: true`; `false` gives `secure: false`; `maxAge` is `31536000`.
- [ ] **Step 2: Run** `npx playwright test tests/unit/meetings/ --project=chromium`. Expected: FAIL.
- [ ] **Step 3: Implement `voter.ts`, then change the route:**
  - Add the three dynamic exports.
  - POST parses with `topicSubmissionSchema` and always inserts `is_anonymous: false` with the trimmed name.
  - GET loads the voter's likes with a single query: `.from('meeting_idea_likes').select('idea_id').eq('voter_key', key).in('idea_id', ids)`, run only when `ids.length > 0` and there's a valid key. It maps `liked_by_me`.
  - Errors carry a `code`.
- [ ] **Step 4: Append to `Docs/bugs/bugs.md`.**
  - How found: spec review on 2026-11-29.
  - Root cause: POST treated `submitter_name` as optional and nulled it when `is_anonymous` was true.
  - Fix: a shared zod schema requires a trimmed 1–100 name, and the name is always stored.
- [ ] **Step 5: Run** the unit tests, `npm run type-check` and `npm run lint`. Expected: PASS.
- [ ] **Step 6: Commit** (if authorized) the 4 files, message `fix: require submitter name and return likes in meeting ideas API`.

### Task 4: Like API route and rate limiter

**Files:**
- Create: `src/lib/meetings/rate-limit.ts`
- Create: `src/app/api/meetings/[id]/ideas/[ideaId]/like/route.ts`
- Test: `tests/unit/meetings/rate-limit.spec.ts`

**Interfaces:**
- Consumes: `canLike` (Task 1); `VOTER_COOKIE`, `readVoterKey`, `newVoterKey`, `voterCookieOptions` (Task 3); `verifyJWT` from `@/lib/auth/jwt`.
- Produces (in `rate-limit.ts`):
  - `export function createRateLimiter(opts: { limit: number; windowMs: number }): { hit(key: string, now?: number): boolean }`, where `true` means allowed.
  - `export const likeRateLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 })`. It is per server instance, which the spec accepts.
- Produces: `PUT /api/meetings/[id]/ideas/[ideaId]/like` with body `{ liked: boolean }`. On success it returns 200 `data: { likes_count: number, liked: boolean }`. Checks, in this order:

  | Condition | Status | `code` |
  |---|---|---|
  | Request has a valid admin `auth-token` | 403 | `admin_cannot_like` |
  | Rate limited | 429 | `rate_limited` |
  | Idea not in this meeting | 404 | `not_found` |
  | `!canLike(...)` | 403 | `idea_closed` or `meeting_closed` |
  | Bad body | 400 | `validation` |

  - The `beeri_voter` cookie is set on the response when the request had none.

- [ ] **Step 1: Write the failing test** `rate limiter allows 30 per window then blocks, per key`:
  - Calls 1–30 at `now=0` give `true`.
  - Call 31 gives `false`.
  - Another key at `now=0` gives `true`.
  - Same key at `now=60_001` gives `true`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement the limiter** (sliding window of timestamps per key, pruned on each hit) **and the route:**
  - Load `meeting_ideas` by `id = ideaId` and `meeting_id = id`, together with the meeting's `is_open, status`.
  - `liked: true` → `upsert({ idea_id, voter_key }, { onConflict: 'idea_id,voter_key', ignoreDuplicates: true })`.
  - `liked: false` → `delete().eq('idea_id', ideaId).eq('voter_key', key)`. This removes only this device's own row.
  - Then re-read `likes_count`.
  - Add the three dynamic exports.
- [ ] **Step 4: Run** the unit tests, `npm run type-check` and `npm run lint`. Expected: PASS. Endpoint behaviour is verified in Task 10.
- [ ] **Step 5: Commit** (if authorized) the 3 files, message `feat: like endpoint for meeting topics`.

### Task 5: Translations and status relabel

**Files:**
- Modify: `messages/he.json`, `messages/ru.json`
- Test: `tests/unit/meetings/i18n-keys.spec.ts`

**Interfaces:**
- Produces:
  - Namespace `meetingAgenda`, with the keys below, for Tasks 6–7.
  - `admin.records.meetings.detail` gains `likesCount`, `sortNew`, `sortTop`, `pdf.likes` for Task 8.
  - The values of `statusPending/statusDiscussed/statusDecided` change.

- [ ] **Step 1: Write the failing test** `meetingAgenda keys match in he and ru and statuses are relabelled`:
  - Read both JSON files from disk.
  - The flattened key sets under `meetingAgenda` are equal and no value is empty.
  - `he.admin.records.meetings.detail.statusPending === 'חדש'` (and `בטיפול`, `טופל`); in ru, `Новая`, `В работе`, `Решена`.
  - `likesCount`, `sortNew`, `sortTop`, `pdf.likes` exist in both.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Add the copy exactly** (he → ru). ICU plurals as shown.

  | key | he | ru |
  |---|---|---|
  | header.committee | ועד ההורים | Родительский комитет |
  | header.share | שיתוף בוואטסאפ | Поделиться в WhatsApp |
  | header.adminBadge | מחובר כמנהל | Вы вошли как администратор |
  | form.nameLabel | השם שלך | Ваше имя |
  | form.namePlaceholder | שם פרטי ושם משפחה | Имя и фамилия |
  | form.sendingAs | שולח/ת בשם {name} | Отправляете как {name} |
  | form.changeName | שינוי | Изменить |
  | form.topicLabel | מה תרצו להעלות? | Что вы хотите поднять? |
  | form.topicPlaceholder | לדוגמה: מתי יתקנו את המזגנים בכיתות ה׳? | Например: когда починят кондиционеры в 5-х классах? |
  | form.charsLeft | {count, plural, one {נשאר תו אחד} other {נשארו # תווים}} | {count, plural, one {Остался # символ} few {Осталось # символа} many {Осталось # символов} other {Осталось # символа}} |
  | form.charsLimit | הגעת ל-200 תווים | Достигнут предел в 200 символов |
  | form.submit / form.submitting | שליחה / שולח… | Отправить / Отправка… |
  | form.privacy | השם והנושא גלויים לכל מי שקיבל את הקישור | Имя и тема видны всем, у кого есть ссылка |
  | form.sent | נשלח, תודה! הנושא שלך מופיע ראשון ברשימה | Отправлено, спасибо! Ваша тема — первая в списке |
  | form.errorName | צריך למלא שם | Нужно указать имя |
  | form.errorTopicEmpty | צריך לכתוב נושא או שאלה | Нужно написать тему или вопрос |
  | form.errorTopicShort | קצר מדי, צריך לפחות 2 תווים | Слишком коротко, нужно минимум 2 символа |
  | form.errorSubmit | שגיאה בשליחה, נסו שוב | Ошибка отправки, попробуйте ещё раз |
  | form.closedTitle | הרשימה סגורה לנושאים חדשים | Список закрыт для новых тем |
  | form.closedBody | אפשר להמשיך לעקוב כאן אחרי הסטטוס | Здесь можно следить за статусом |
  | form.addTopicRow | הוספת נושא | Добавить тему |
  | list.title | כל הנושאים · {count} | Все темы · {count} |
  | list.autoRefresh | מתעדכן אוטומטית | Обновляется автоматически |
  | list.sortLabel / sortNew / sortTop | סדר הרשימה / חדשים / הכי חשובים | Порядок списка / Новые / Самые важные |
  | list.likeHint | לחצו ״גם לי חשוב״ על נושאים שחשובים גם לכם | Нажмите «Мне тоже важно» на темах, которые важны и вам |
  | list.empty | עדיין אין נושאים. אפשר להיות הראשונים! | Тем пока нет. Будьте первыми! |
  | list.emptyFilter | אין כרגע נושאים בסטטוס הזה | Сейчас нет тем с этим статусом |
  | list.mine | שלך | Ваша |
  | list.loading / loadError / notFound | טוען… / שגיאה בטעינת הנושאים / הרשימה לא נמצאה | Загрузка… / Ошибка загрузки тем / Список не найден |
  | list.writeTopic | כתיבת נושא | Написать тему |
  | status.pending / discussed / decided | חדש / בטיפול / טופל | Новая / В работе / Решена |
  | statusMeaning.pending / discussed / decided | התקבל / הוועד מטפל / נסגר | получена / комитет занимается / закрыта |
  | like.button | גם לי חשוב | Мне тоже важно |
  | like.count | {count, plural, one {הורה אחד} other {# הורים}} | {count, plural, one {# родитель} few {# родителя} many {# родителей} other {# родителя}} |
  | like.ariaLike / ariaUnlike / ariaClosed | גם לי חשוב ({countText}) / ביטול ״גם לי חשוב״ ({countText}) / הנושא נסגר ({countText}) | Мне тоже важно ({countText}) / Убрать «Мне тоже важно» ({countText}) / Тема закрыта ({countText}) |
  | like.error / like.tooFast | לא הצלחנו לשמור, נסו שוב / יותר מדי לחיצות, נסו שוב בעוד רגע | Не удалось сохранить, попробуйте ещё раз / Слишком много нажатий, попробуйте чуть позже |
  | admin.filterLabel / filterAll / statusGroup | סינון לפי סטטוס / הכול / סטטוס | Фильтр по статусу / Все / Статус |
  | admin.rank | מקום {rank} | Место {rank} |
  | admin.statusChanged / undo / statusError | הסטטוס שונה ל״{status}״ / ביטול / שגיאה בעדכון הסטטוס | Статус изменён на «{status}» / Отменить / Ошибка обновления статуса |
  | admin.shareWhatsApp / copy / copied | שליחת הקישור בוואטסאפ / העתקה / הועתק | Отправить ссылку в WhatsApp / Копировать / Скопировано |
  | share.text | אפשר להוסיף כאן נושאים ולסמן ״גם לי חשוב״ על מה שחשוב לכם: | Здесь можно добавить темы и отметить «Мне тоже важно»: |

  Admin detail additions:
  - `likesCount` = the same ICU as `like.count`.
  - `sortNew` / `sortTop` = the same as `list.*`.
  - `pdf.likes` = `גם לי חשוב` / `Мне тоже важно`.
- [ ] **Step 4: Run** the test and `npm run type-check`. Expected: PASS. Check that both files still parse as JSON.
- [ ] **Step 5: Commit** (if authorized), message `i18n: meeting agenda copy and new status labels`.

### Task 6: Public page — parent view

**Files:**
- Modify: `src/components/features/meetings/MeetingAgendaPage.tsx`. This is the container: fetch, 15s poll, merge, sort snapshot, like debounce, floating pill.
- Create, under `src/components/features/meetings/agenda/`:
  - `api.ts`, `deviceMemory.ts`
  - `TopicForm.tsx`, `TopicCard.tsx`, `SortToggle.tsx`
- Test: `tests/e2e/meetings/fixtures.ts`, `tests/e2e/meetings/agenda-parent.spec.ts`

**Interfaces:**
- Consumes: Task 1 helpers and constants; the Task 3/4 endpoints; Task 5 `meetingAgenda` keys.
- Produces (`agenda/api.ts`):
  ```ts
  export class AgendaApiError extends Error { constructor(public status: number, public code?: AgendaErrorCode) }
  export interface AgendaData { meeting: Pick<Meeting,'id'|'title'|'meeting_date'|'is_open'|'status'>; ideas: MeetingIdea[] }
  export function fetchAgenda(meetingId: string): Promise<AgendaData>          // GET ?_t=Date.now(), cache:'no-store'
  export function submitTopic(meetingId: string, input: TopicSubmission): Promise<{ id: string; created_at: string }>
  export function putLike(meetingId: string, ideaId: string, liked: boolean): Promise<{ likes_count: number; liked: boolean }>
  export function patchStatus(meetingId: string, ideaId: string, status: DiscussionStatus): Promise<void>
  ```
- Produces (`agenda/deviceMemory.ts`; every function swallows storage errors):
  - Key `beeri.meeting.submitterName`: `loadSavedName(): string`, `saveName(name: string): void`.
  - Key `beeri.meeting.myIdeaIds`, keeping the last 200: `loadMyIdeaIds(): Set<string>`, `rememberMyIdea(id: string): void`.
- Produces (components):
  - `TopicForm({ meetingId, isOpen, collapsible?: boolean, onSubmitted(idea: MeetingIdea) })`. It builds the idea from the response: `discussion_status: 'pending'`, `likes_count: 0`, `liked_by_me: false`, `is_anonymous: false`.
  - `TopicCard({ idea, mode: 'parent' | 'admin', isMine, isFresh, rank?: number, likeEnabled, onToggleLike(id), onStatusChange(id, status) })`. The root is `<article data-testid="topic-card" data-idea-id={id}>`.
  - `SortToggle({ value: AgendaSort, onChange })`, rendered as two `<button aria-pressed>` inside `role="group"`.
- DOM contract for tests:
  - Topic textarea `id="topic-input"`, name input `id="name-input"`.
  - Like button: `aria-pressed`, `aria-disabled`, visible text `גם לי חשוב` plus the count.
  - Floating pill: a button with text `כתיבת נושא`.
- Layout follows the mock artboard `OnePageMobile`:
  - A compact banner of about 68px. It must not use `<header>`.
  - Form card, then list heading with `מתעדכן אוטומטית`, sort toggle, hint, legend, cards.
  - Like button: about 46px pill; pressed state is filled Prussian `#003153` with a filled icon; muted grey when disabled.
  - Status chip colours: new `#FFF1C7` / `#6B4700`, in progress `#DDF1F7` / `#064E61`, done `#003153` / `#FFFFFF`.
  - "Fresh" highlight: a 2px `#0D98BA` border until the next input change.

- [ ] **Step 1: Write the fixtures** in `tests/e2e/meetings/fixtures.ts`:
  - `MEETING_ID = '00000000-0000-4000-8000-00000000a9e1'`.
  - `buildIdeas(): MeetingIdea[]`, matching the mock seeds:

    | id | status | likes | liked_by_me | created |
    |---|---|---|---|---|
    | i1 | pending | 9 | false | 2026-11-29T06:40Z |
    | i2 | discussed | 14 | true | 2026-11-28 |
    | i3 | pending | 4 | false | 2026-11-26 |
    | i4 | decided | 11 | false | 2026-11-24 |

  - `stubAgendaApi(page, opts?: { meeting?: Partial<Meeting>; ideas?: MeetingIdea[]; postStatus?: number; putStatus?: number; putDelayMs?: number })` returns `{ requests: Array<{ method: string; url: string; body: unknown }>, setIdeas(ideas: MeetingIdea[]): void }`.
  - It routes `**/api/meetings/*/ideas**` (GET/POST), `**/like` (PUT) and `PATCH **/ideas/*`.
  - A successful POST appends the topic to its list (ids `new-1`, `new-2`, …), so later GETs and reloads include it.
  - `page.clock.install()` keeps time flowing; tests jump ahead with `runFor`.
- [ ] **Step 2: Write the failing tests** in `agenda-parent.spec.ts`, with `test.use({ viewport: { width: 390, height: 844 } })` and `page.clock.install()` before `goto('/he/meetings/' + MEETING_ID)`. Test names and key assertions:
  - `empty submit shows both field errors and sends nothing`: shows `צריך למלא שם` and `צריך לכתוב נושא או שאלה`; no POST; `#name-input` has focus.
  - `whitespace-only fields count as empty`: fill `'   '` in both fields; the same two errors; no POST.
  - `one-character topic shows the short error`: `קצר מדי, צריך לפחות 2 תווים`.
  - `send posts trimmed values, remembers the name and marks the topic as mine`:
    - The POST body has `{ submitter_name: 'test-דנה', title: 'test-נושא לבדיקה' }`.
    - The banner text equals `form.sent`. The first card has `שלך` and a `2px` border.
    - `שולח/ת בשם test-דנה` is shown. After `page.reload()` it's still shown, and that card still has `שלך`.
    - The parent sort is `חדשים`.
  - `enter in the topic sends`: `press('Enter')`; one POST.
  - `counter appears at 40 left and the field stops at 200`: type 160 characters → `נשארו 40 תווים`; `maxlength` is `200`.
  - `inputs are at least 16px and controls at least 44px`: computed `font-size` of `#name-input` and `#topic-input` is ≥16; the bounding-box height of the like button, the sort buttons and the submit button is ≥44.
  - `like toggles optimistically and sends the final state after debounce`:
    - Click i1's like → `aria-pressed="true"` and count `10` immediately.
    - `page.clock.runFor(400)` → one PUT `{ liked: true }`.
  - `double tap on like ends unchanged and sends nothing`: two clicks, `runFor(400)` → `aria-pressed="false"`, count `9`, 0 PUTs.
  - `like rolls back when the server fails`: with `putStatus: 500`, the count returns to `9` and the toast shows `לא הצלחנו לשמור, נסו שוב`.
  - `like is disabled on a done topic`: i4 has `aria-disabled="true"`; clicking it sends no PUT. With i4 seeded `liked_by_me: true`, it also shows `aria-pressed="false"` (muted, not pressed).
  - `sort defaults to newest and can switch to most liked`:
    - The card order is i1, i2, i3, i4.
    - After clicking `הכי חשובים`: i2, i4, i1, i3.
  - `own like does not reorder until the next poll`:
    - In `הכי חשובים`, liking i1 doesn't move it. The order stays i2, i4, i1, i3.
    - After `setIdeas` (i1 at 15 likes) and `runFor(15000)`, i1 is first.
  - `poll during an in-flight like keeps the local state`: with `putDelayMs: 20000`, click i1, `runFor(15400)` → count still `10`, pressed.
  - `closed meeting hides the form and disables likes`: with `meeting: { is_open: false }`, `הרשימה סגורה לנושאים חדשים` is visible and every like has `aria-disabled="true"`.
  - `failed send keeps the text and adds no card`: with `postStatus: 500`, the textarea keeps its text, `שגיאה בשליחה, נסו שוב` is visible, and the card count is unchanged.
  - `storage errors do not block sending`: `addInitScript` makes `Storage.prototype.setItem` throw; sending still adds the card.
  - `long unbroken topic wraps without horizontal scroll`: a 200-character idea with no spaces → `document.documentElement.scrollWidth <= 390`.
  - `floating write button appears after scrolling and focuses the topic`:
    - Use 12 ideas and `window.scrollTo(0, 2000)` → `כתיבת נושא` is visible.
    - Clicking it → `#topic-input` is focused.
  - `hebrew is RTL and russian is LTR with russian copy`: on `/he`, `html[dir=rtl]`; on `/ru/meetings/<id>`, `dir=ltr` and `Мне тоже важно` is visible.
- [ ] **Step 3: Run** with `npm run dev` running: `npx playwright test tests/e2e/meetings/agenda-parent.spec.ts --project=chromium`. Expected: FAIL, because the old page lacks these elements.
- [ ] **Step 4: Implement** the files per Interfaces.
  - The like debounce lives in the container: a `Map<ideaId, timeout>` plus the server-known state per idea. After 400ms, send the PUT only if the desired state differs from the server state.
  - While a PUT is in flight its id is in `pendingLikeIds`, so poll results go through `mergePolledIdeas`.
  - The sort snapshot is `string[]`, recomputed with `sortIdeas` on sort change, poll merge and submit, and applied with `applyOrder`.
  - The floating pill uses a `window` scroll listener (`scrollY > 260`).
  - Share uses `https://wa.me/?text=` + `encodeURIComponent(t('share.text') + '\n' + url)`.
  - Dates use date-fns with the `he`/`ru` locale.
  - `isAdmin` is false in this task. Task 7 adds the admin branch.
- [ ] **Step 5: Run** the spec, `npm run type-check` and `npm run lint`. Expected: all PASS.
- [ ] **Step 6: Commit** (if authorized) the 9 files, message `feat: mobile-first meeting topics page with likes (parent view)`.

### Task 7: Public page — admin view

**Files:**
- Create: `src/components/features/meetings/agenda/AdminControls.tsx`, exporting `FilterTiles`, `UndoBar`, `AdminShareBar`
- Modify: `src/components/features/meetings/MeetingAgendaPage.tsx`, `agenda/TopicCard.tsx`, `agenda/TopicForm.tsx` (the `collapsible` branch)
- Test: `tests/e2e/meetings/agenda-admin.spec.ts`; add `loginAsAdminCookie` to `tests/e2e/meetings/fixtures.ts`

**Interfaces:**
- Consumes: Task 6 components and API helpers.
- Produces:
  - `FilterTiles({ ideas: MeetingIdea[]; value: DiscussionStatus | 'all'; onChange })`: 4 buttons with `aria-pressed`, each showing its count.
  - `UndoBar({ statusLabel: string; onUndo(): void })`.
  - `AdminShareBar({ url: string; shareText: string })`.
  - `loginAsAdminCookie(context: BrowserContext): Promise<void>`:
    - Calls `loadEnvConfig(process.cwd())` from `@next/env` and signs `{ role: 'admin' }`, HS256, 1h, with `jose` `SignJWT` and `process.env.JWT_SECRET`.
    - Adds the `auth-token` cookie for `http://localhost:4500`.
    - Calls `test.skip(!process.env.JWT_SECRET, ...)`.
- Layout follows the mock:
  - Filter tiles pinned under the banner (62px).
  - Sort toggle defaults to `הכי חשובים`.
  - Rank badge: a 28px Prussian circle.
  - Count chip: the thumbs-up icon plus `like.count`, with no like button.
  - Status segments are 48px tall. The undo bar is dark `#10212B` and sits above the share bar.
  - Share bar: WhatsApp (primary) plus copy (`navigator.clipboard.writeText`, label flips to `הועתק` for 2.5s).
  - The parent form is collapsed behind a `הוספת נושא` row.

- [ ] **Step 1: Write the failing tests** (viewport 390×844, `loginAsAdminCookie` and `stubAgendaApi` in `beforeEach`):
  - `admin defaults to most important with ranks and count chips and no like button`:
    - Card order is i2, i4, i1, i3, with rank badges `1` to `4`.
    - The text `14 הורים` is visible.
    - There's no button named `גם לי חשוב`.
  - `filter tiles show counts and filter the list`: the `חדש` tile shows `2`; clicking it shows only i1 and i3, with ranks 1 and 2.
  - `status change patches immediately and undo restores it`:
    - Click `בטיפול` on i1 → `PATCH { discussion_status: 'discussed' }`, and the bar shows `הסטטוס שונה ל״בטיפול״`.
    - Click `ביטול` → a second `PATCH { discussion_status: 'pending' }`.
    - After `runFor(5000)` the bar is gone.
  - `copy link flips the label`: after `grantPermissions(['clipboard-read','clipboard-write'])`, clicking `העתקה` shows `הועתק`.
  - `admin form is collapsed behind one row`: `#topic-input` is hidden until `הוספת נושא` is clicked.
  - `like endpoint is never called from the admin view`: 0 PUT requests after interacting with cards.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/meetings/agenda-admin.spec.ts --project=chromium`. Expected: FAIL.
- [ ] **Step 3: Implement** per Interfaces.
  - Status changes are sent immediately; failure rolls back and shows the `admin.statusError` toast.
  - Undo sends the previous status. The undo timer is `UNDO_MS`.
  - Rank = index + 1 inside the filtered, sorted list.
- [ ] **Step 4: Run** both meetings specs, `npm run type-check` and `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** (if authorized), message `feat: admin controls on meeting topics page`.

### Task 8: Admin meeting detail page — likes and ranking

**Files:**
- Modify: `src/app/[locale]/(admin)/admin/meetings/[id]/page.tsx`
- Test: `tests/e2e/meetings/admin-detail.spec.ts`

**Interfaces:**
- Consumes: `sortIdeas`, `AgendaSort` (Task 1); Task 5 keys `likesCount`, `sortNew`, `sortTop`, `pdf.likes`; `stubAgendaApi` and `loginAsAdminCookie` (Tasks 6–7).
- Produces:
  - A `SortToggle` on this page (default `top`), with a likes count next to each idea.
  - The status buttons use the new labels.
  - The hidden PDF table is sorted by likes and gains a `pdf.likes` column.

- [ ] **Step 1: Write the failing tests:**
  - `detail page ranks ideas by likes and shows counts`: `goto('/he/admin/meetings/' + MEETING_ID)` → the first idea heading starts with `1.` and contains i2's text; `14 הורים` is visible.
  - `status labels use the new names`: buttons `חדש`, `בטיפול`, `טופל` are visible.
  - `pdf table follows the likes order`: the hidden print table rows (`page.locator('table tbody tr')`) start with i2, and the header row contains `גם לי חשוב`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the existing delete-idea button and its confirm dialog unchanged.
- [ ] **Step 4: Run** all three meetings e2e specs, `npm run type-check` and `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** (if authorized), message `feat: likes ranking on admin meeting page`.

### Task 9: Apply the migration to production — CONTROLLER + USER ONLY (not a subagent task)

The migration touches the live database, so the controller does this with the user, one gate at a time.

- [ ] **Step 1: Live check.** Ask the user to run this in the Supabase SQL editor and paste the result:
  ```sql
  select relname, relrowsecurity from pg_class where relname in ('meetings','meeting_ideas','meeting_idea_likes');
  select tablename, policyname, cmd, roles from pg_policies where tablename in ('meetings','meeting_ideas');
  select proname from pg_proc where proname = 'update_updated_at_column';
  ```
  - Expected: RLS is false on both tables; at most the policy `Admins can update idea status` exists; `update_updated_at_column` exists.
  - **Anything else:** stop and report to the user.
- [ ] **Step 2: Backup.** Run `npm run supabase:backup` (or, if it can't connect, `npm run supabase:export`). Confirm a new file under `backups/` and tell the user its name and size.
- [ ] **Step 3: Ask the user for explicit OK** to apply `supabase/migrations/20261129000000_meeting_idea_likes_and_rls.sql`. The user pastes it into the SQL editor.
- [ ] **Step 4: Post-check.** Run the Step 1 queries again plus `select count(*) from meeting_idea_likes; select count(*) filter (where likes_count <> 0) from meeting_ideas;`.
  - Expected: RLS is true on all three tables.
  - Policies are exactly `Public can read meetings` and `Public can read meeting ideas`.
  - Both counts are `0`.
- [ ] **Step 5: Smoke-check the live app read path.** With the dev server, open an existing meeting link; topics load with `likes_count` and no API errors appear in the server log.

### Task 10: Gated API integration test — CONTROLLER + USER ONLY

**Files:**
- Test: `tests/api/meetings-likes.spec.ts`

- [ ] **Step 1: Write the spec.**
  - `test.skip(process.env.ALLOW_PROD_WRITE_TESTS !== '1')`; `loadEnvConfig`; service-role client.
  - `beforeAll`: insert one meeting with title `test-likes-<Date.now()>`, `is_open: true`, `status: 'open'`, `meeting_date: now`, and keep its id.
  - `afterAll`: delete that meeting **by exact id** (the cascade removes its ideas and likes).
  - Tests:
    - `post without a name is rejected`: 400 with `code: 'validation'`.
    - `post with name creates an idea`: 200; the row has `submitter_name = 'test-bot'`.
    - `like twice from one device counts once and sets the voter cookie`: the first PUT response has `set-cookie` containing `beeri_voter=` and `HttpOnly`; `likes_count` is `1` after two PUTs.
    - `unlike returns to zero`.
    - `second device adds a second like`: a new `request.newContext()` gives `likes_count` `2`.
    - `admin cookie cannot like`: 403 `admin_cannot_like`.
    - `decided idea refuses likes`: set `discussion_status` via service role, then 403 `idea_closed`.
    - `anon key cannot write meeting tables`: an anon client `.update({ discussion_status: 'pending' })` on the idea changes 0 rows (re-read via service role shows the value unchanged), and an anon insert into `meeting_idea_likes` errors.
- [ ] **Step 2: Ask the user for OK**, then run `ALLOW_PROD_WRITE_TESTS=1 npx playwright test tests/api/meetings-likes.spec.ts --project=chromium` with the dev server up. Expected: 8 passed.
- [ ] **Step 3: Confirm cleanup** via service role: `select count(*) from meetings where title like 'test-likes-%'` returns `0`. Report it to the user.
- [ ] **Step 4: Commit** (if authorized) the spec, message `test: gated integration tests for meeting likes`.

### Task 11: Feature docs and final verification

**Files:**
- Create: `Docs/features/meetings/README.md`. Include: what the page does, who sees what, routes and API (with codes), the likes design and its honest limit, the decisions D1–D6, how to run the tests, and the production gates.

- [ ] **Step 1: Write the README.**
- [ ] **Step 2: Run the full verification:**
  - `npm run type-check`
  - `npm run lint`
  - `npx playwright test tests/unit/meetings/ tests/e2e/meetings/ --project=chromium`

  Expected: all pass. Report the exact counts to the user.
- [ ] **Step 3: Manual mobile check.** Use the run skill or Playwright MCP at 390×844, in he and ru: parent send → like → admin status → undo. Take screenshots for the user.
- [ ] **Step 4: Commit** (if authorized) the README. Deploying to Vercel happens only when the user asks.
