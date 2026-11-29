# Meeting topics — נושאים לפגישה (`/he/meetings/[id]`, `/ru/meetings/[id]`)

A public, mobile-first page where parents add topics for a meeting and mark other parents' topics with **"גם לי חשוב"** ("important to me too"). The committee sees which topics matter to the most parents and tracks each one through חדש → בטיפול → טופל. Likes and the redesigned page were added 2026-11-29.

Spec: `Docs/superpowers/specs/2026-11-29-meeting-topics-mobile-design.md`. Plan: `Docs/superpowers/plans/2026-11-29-meeting-topics-likes.md`.

## Who sees what

The same URL serves two views. The server component (`src/app/[locale]/meetings/[id]/page.tsx`) checks the `auth-token` cookie and passes `isAdmin` to `MeetingAgendaPage`. The meetings layout hides the app's `nav` / `header` / `footer`, so the page has its own top bar.

**Parent (anyone with the link, no login)**
- Top bar: "ועד ההורים", the meeting title, a WhatsApp share button.
- Form: name + topic ("מה תרצו להעלות?"). A name is required; submissions are never anonymous, and the form says so ("השם והנושא גלויים לכל מי שקיבל את הקישור").
- List of all topics with a count, a sort toggle (חדשים / הכי חשובים, default **חדשים**), a status legend, and a "גם לי חשוב" button with a count on every card. The button follows the Facebook Like pattern: no border, gray (`#65676B`) until pressed, then Facebook blue (`#0866FF`) with a filled thumb. A parent may like their own topic. Likes can be taken back.
- The list refreshes itself every 15 seconds.
- On a closed meeting the form is replaced by "הרשימה סגורה לנושאים חדשים", the like hint is hidden and all like buttons are disabled. A screen reader hears "הרשימה סגורה (N הורים)" on an open topic and "הנושא נסגר (N הורים)" on a טופל topic.

**Admin (logged in, same page)**
- Top bar shows "מחובר כמנהל".
- Sticky status filter tiles with counts (הכול / חדש / בטיפול / טופל).
- Sort defaults to **הכי חשובים**; in that sort each card has a rank badge (position inside the current filter).
- Cards show the like count and three status buttons instead of a like button. **The admin cannot like.**
- The form is collapsed behind one row ("הוספת נושא").
- Bottom bar: send the link on WhatsApp, copy the link (if the browser refuses clipboard access a toast says "לא הצלחנו להעתיק, העתיקו ידנית"). An undo bar appears above it after a status change.

**Admin meeting page (`/admin/meetings/[id]`)** — the existing page, extended:
- Each idea shows its like count; a sort toggle (default: most liked) orders the list.
- Status labels use the new names.
- The PDF export has a likes column and is **always in likes order**, whatever the on-screen sort.

## Routes and API

All responses are JSON: `{ success: true, data }` or `{ success: false, error, code }`. `error` is Hebrew text for logs; the client maps `code` to a translation. The ideas and like routes are `force-dynamic` and never cached.

### `GET /api/meetings/[id]/ideas`
Public. Returns `data: { meeting, ideas }` and `count`. `meeting` has `id, title, meeting_date, description, is_open, status, ideas_count`. Each idea has all `meeting_ideas` columns plus `likes_count` and `liked_by_me` (true when this device's voter cookie liked it).

The likes lookup is one query by `voter_key` (indexed), narrowed to this meeting's ideas in code, so it does not grow with the number of topics. **If that lookup fails the list still loads**: the error is logged and every idea comes back with `liked_by_me: false`.

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | no such meeting |
| 500 | `server` | meeting or ideas query failed (a failed likes lookup is not an error, see above) |

### `POST /api/meetings/[id]/ideas`
Public. Body: `{ submitter_name, title, submission_locale? }`. Name 1–100 characters, title 2–200, both trimmed; `submission_locale` is `he` or `ru` (default `he`). Returns `data: { id, created_at }`.

Checks run in this order:

| Status | `code` | When |
|---|---|---|
| 429 | `rate_limited` | over 10 topic requests in 10 minutes from this IP (every POST counts, valid or not). The form shows `meetingAgenda.form.errorTooFast` |
| 400 | `validation` | bad body; `details` lists `name_required`, `name_too_long`, `topic_too_short`, `topic_too_long` |
| 404 | `not_found` | no such meeting |
| 403 | `meeting_closed` | meeting is not open (`is_open` and `status = 'open'` are both required) |
| 500 | `server` | insert failed |

### `PUT /api/meetings/[id]/ideas/[ideaId]/like`
Public. Body: `{ liked: boolean }`. Idempotent: sends the state the device wants, not a toggle. Returns `data: { likes_count, liked }`. A first-time device gets the `beeri_voter` cookie on the response.

Checks run in this order:

| Status | `code` | When |
|---|---|---|
| 403 | `admin_cannot_like` | request carries a valid admin `auth-token` |
| 429 | `rate_limited` | over 120 like requests/minute from this IP |
| 429 | `rate_limited` | no valid voter cookie and this IP already got 200 new voter keys in 10 minutes |
| 429 | `rate_limited` | over 30 like changes/minute for this voter |
| 404 | `not_found` | ids are not UUIDs, or the idea is not in this meeting |
| 403 | `idea_closed` | the idea is טופל (`decided`) |
| 403 | `meeting_closed` | the meeting is closed |
| 400 | `validation` | body is not `{ liked: boolean }` |
| 500 | `server` | database error, or `JWT_SECRET` missing |

### `PATCH` / `DELETE /api/meetings/[id]/ideas/[ideaId]`
Admin only. `PATCH` body: `discussion_status` (`'pending' | 'discussed' | 'decided'`) and/or `response_text`, with at least one of them. Success returns `{ success: true, data: <updated idea> }`. Errors carry a `code`: `unauthorized` (401), `validation` (400), `not_found` (404), `server` (500). `DELETE` is unchanged and its responses still have **no `code` field**.

## The likes design

- **One like per device.** The first like request from a device creates a random UUID (the voter key) and stores it in the `beeri_voter` cookie: `httpOnly`, `sameSite=lax`, one year, `secure` in production. The database has a unique key on `(idea_id, voter_key)`, so a second like from the same device is a no-op.
- **Signed cookie.** The cookie value is `<uuid>.<HMAC-SHA256 signature>`, signed with `JWT_SECRET` (`src/lib/meetings/voter.ts`). Only keys this server issued are accepted. An unsigned, forged or tampered cookie is treated as no cookie: the request is charged to the new-voter limit and gets a fresh key. The database stores the plain UUID.
- **The admin can't like.** The like route refuses any request with a valid admin session, and the admin view has no like button.
- **One like request in flight per device.** The page sends every like `PUT` through one queue (`likeQueue` in `useAgenda.ts`), whatever the topic. A first-time device has no cookie yet; two requests at once would each be issued a different voter key and the browser would keep only one, leaving the other like counted but orphaned. The queue is per open page: two tabs opened at the same moment on a brand-new device can still race.
- **Frozen likes.** Likes can't be added or removed on a topic marked טופל or on a closed meeting. The counts stay visible.
- **Rate limits** (`src/lib/meetings/rate-limit.ts`), sliding window, over the limit → 429:
  - 30 like changes per minute per voter key;
  - 120 like requests per minute per IP, whatever cookie they carry;
  - 200 new voter keys per 10 minutes per IP;
  - 30 topic submissions (`POST`) per 10 minutes per IP (`topicIpRateLimiter`).
  
  The IP is `req.ip`, else the first `x-forwarded-for` entry, else one shared `unknown` bucket. State is an in-memory `Map` per server instance, capped at 10,000 keys (oldest evicted).

### Honest limits

This stops casual repeat-clicking. It is not a secure vote.

- **A determined person can still add likes.** Clearing cookies, private windows, other devices or other networks each give a new voter key. The caps bound how fast (200 new keys per 10 minutes per IP), not whether.
- **Limits are per instance.** Vercel runs several serverless instances and recycles them; each has its own counters, so the real ceiling is higher than the numbers above, and counters reset on a cold start.
- **Rotating `JWT_SECRET` re-enables likes.** All voter cookies become invalid, every device gets a new key, and each can like the same topics once more. Old likes stay counted.
- **Shared school Wi-Fi or carrier NAT can hit the per-IP caps.** More than 200 parents liking for the first time from one IP within 10 minutes will see "יותר מדי לחיצות, נסו שוב בעוד רגע" until the window moves on. The topic cap is lower: after 30 topic submissions from one IP in 10 minutes, everyone behind that IP sees "שלחתם הרבה נושאים, נסו שוב בעוד כמה דקות".
- `x-forwarded-for` is trusted as sent. That is fine on Vercel, which sets it; behind another proxy it could be spoofed.

## Data

Migration: `supabase/migrations/20261129000000_meeting_idea_likes_and_rls.sql` (additive, idempotent, one transaction).

- **`meeting_idea_likes`** — `id`, `idea_id` (FK to `meeting_ideas`, `ON DELETE CASCADE`), `voter_key`, `created_at`, `updated_at`; unique `(idea_id, voter_key)`; index on `voter_key`.
- **`meeting_ideas.likes_count`** — `INTEGER NOT NULL DEFAULT 0`, with an index on `(meeting_id, likes_count DESC)`. A trigger on `meeting_idea_likes` (`update_meeting_idea_likes_count`) adds 1 on insert and subtracts 1 on delete, never below 0. The API never writes `likes_count` itself; it reads it back after the write.
- **Likes bump `meeting_ideas.updated_at`**, because the trigger updates the idea row. Don't sort or diff ideas on `updated_at`.
- **RLS is ON with ZERO policies** on `meetings`, `meeting_ideas` and `meeting_idea_likes`. Only the API routes, which use the service role key, can read or write them. The anon key gets no rows and no writes. The migration also drops every older policy on these tables.
  - This is **stricter than spec D5**, which said "public read only". A security review before the migration found that a public `SELECT` policy would let anyone with the anon key list every meeting (including drafts) and every idea with names. No app code reads these tables with the anon key, so the read policies were removed. A future feature that reads these tables from the browser with the anon key will get empty results; go through the API instead.

## Decisions (spec §8)

- **D1** — One like per device: cookie + unique key. (Later hardened with the signed cookie and IP limits.)
- **D2** — Status labels changed everywhere to חדש / בטיפול / טופל, including the admin meeting page.
- **D3** — The legend for טופל reads "טופל · נסגר".
- **D4** — Additive migration on production, after a backup, with the owner's explicit OK.
- **D5** — RLS enabled in this work, writes only through the API. Built stricter than written: no public read either (see Data).
- **D6** — Neutral page copy. The page serves every meeting; the meeting title carries the context. No `kind` column.

## Status labels

| Stored (`discussion_status`) | Label (he) | Legend meaning |
|---|---|---|
| `pending` | חדש | התקבל |
| `discussed` | בטיפול | הוועד מטפל |
| `decided` | טופל | נסגר |

Stored values did not change, only the labels. Keys: `meetingAgenda.status.*` and `meetingAgenda.statusMeaning.*`.

## Mobile UX details

Built for a 390px phone; inputs are at least 16px (no iOS zoom) and controls at least 44px.

- **Remembered name.** After the first send the name is kept in `localStorage` (`beeri.meeting.submitterName`). The form then shows "שולח/ת בשם …" with a "שינוי" link.
- **Own topics.** IDs of topics sent from this device are kept in `localStorage` (`beeri.meeting.myIdeaIds`, last 200) and those cards get a "שלך" mark. Storage errors (private mode) are swallowed: sending still works, the device just doesn't remember.
- **Enter sends.** Enter in the name field moves to the topic; Enter in the topic sends; Shift+Enter is a new line. IME composition is respected.
- **Character counter.** Hidden until 40 characters are left, then "נשארו N תווים"; at the limit, "הגעת ל-200 תווים". The field stops at 200.
- **After sending.** The new topic appears first at once, the sort switches to חדשים, and a "נשלח, תודה!" note shows. A failed send keeps the text.
- **Floating "כתיבת נושא" pill.** Appears after scrolling 260px on an open meeting; tapping it scrolls up and focuses the topic field. Parent view only.
- **Stable order on your own like.** A like updates the count at once but never moves the card. The order is recomputed on the next 15-second poll or when the sort is changed.
- **Optimistic likes.** Taps are debounced 400ms per topic and only the final state is sent, so a double tap sends nothing. Requests for different topics are sent one after another. On failure the card returns to the last server state and a toast shows.
- **Undo for admin status changes.** A status change is saved at once; a bar "הסטטוס שונה ל״…״ · ביטול" stays for 5 seconds. Undo is a second `PATCH`. A failed save rolls the card back, shows an error and offers no undo.
- he is RTL, ru is LTR. All copy is under `meetingAgenda.*` in `messages/he.json` and `messages/ru.json`; the admin meeting page uses `admin.records.meetings.detail.*`.

## Code map

- `src/lib/meetings/agenda.ts` — constants, the submission schema, `sortIdeas`, `canLike`, `isMeetingOpen`, merge helpers (pure).
- `src/lib/meetings/voter.ts` — voter cookie signing and reading.
- `src/lib/meetings/rate-limit.ts` — the limiter and the four limiter instances.
- `src/components/features/meetings/MeetingAgendaPage.tsx` — both views.
- `src/components/features/meetings/agenda/` — `TopicForm`, `TopicCard`, `SortToggle`, `AdminControls`, `useAgenda` (load, poll, likes, status), `useAdminControls` (filter, undo), `api.ts`, `deviceMemory.ts`.

## Tests

Always pass `--reporter=list`: the default HTML reporter serves a report on failure and hangs the run.

**Unit** (no server needed):
```bash
npx playwright test tests/unit/meetings/ --project=chromium --reporter=list
```

**E2E** — needs `npm run dev` on :4500:
```bash
npx playwright test tests/e2e/meetings/ --project=chromium --reporter=list
```
The meeting ideas and like calls are stubbed in `tests/e2e/meetings/fixtures.ts`, so nothing is written. Any other non-GET request to `/api/**` is aborted; other GETs pass through to the dev server as reads. The specs block service workers (the PWA updater reloads the page mid-test otherwise) and run at 390×844.

**Gated production test** — `tests/api/meetings-likes.spec.ts`:
```bash
ALLOW_PROD_WRITE_TESTS=1 npx playwright test tests/api/meetings-likes.spec.ts --project=chromium --reporter=list
```
**This writes to the PRODUCTION database** (local dev points at it). Run it only with the owner's explicit OK, and only after the migration is applied. It creates one `test-likes-<timestamp>` meeting and deletes it by exact id at the end (ideas and likes go with it by cascade). Without the env var all 8 tests are skipped. It refuses to run against anything but `localhost`.

## Production gates

- **Local dev uses the production database.** There is no staging copy. Anything that writes locally writes to production.
- **The migration is applied by hand** in the Supabase SQL editor, after a snapshot backup of the meeting tables (in `backups/supabase/`) and with the owner's OK. It is not applied by a deploy. After applying, check `pg_policies`: there must be zero policies on the three tables.
- **Order matters.** `main` deploys to production, so the migration must be applied before this code is pushed: the like route needs the new table and column.
- Rollback is in a comment at the end of the migration file. It is manual and needs the owner's OK; it drops the likes table and with it all likes.

### Rollback

Dropping `meeting_idea_likes` (with its trigger) and `meeting_ideas.likes_count` is possible, after reverting the code that reads them. **Do not disable RLS again** on `meetings`, `meeting_ideas` or `meeting_idea_likes` as part of a rollback: with RLS off, anyone holding the public anon key can insert, change and delete rows directly. Keep RLS on with zero policies; the API (service role) keeps working either way.

## Known follow-ups

Deferred minors from the build, none blocking:

- A like still waiting for its 400ms debounce is dropped if the parent leaves the page in that moment.
- Two tabs opened at once on a brand-new device can still mint two voter keys (the like queue is per page).
- The likes lookup reads all of one voter's likes (default row cap 1000); a device with more likes than that across all meetings would see some as not liked.
- The limiter evicts by insertion order, not least-recently-used, and uses `NextRequest.ip`, which is removed in Next 15.
- The like-count trigger function has no `SET search_path`. It is correct while only the service role writes.
- The like route sets the voter cookie on 404 and 400 responses too.
- Accessibility polish: the like state is announced twice, the disabled like button shows icon and count only, and some focus rings are missing (the "שינוי" link, the collapsed admin form row).
- Untested paths: the like 429 toast, a stale poll arriving after a submit, undo failure, and the Russian admin copy.

## Replies

An admin can publish one public reply under a meeting topic, styled like a social-media reply.

**Behaviour**
- The reply appears under the topic with the author "ועד ההורים" and a "מנהל" badge. It is visible to everyone who can see the topic.
- Admins get השב / edit / delete controls on the public agenda page. Marking a topic "טופל" nudges the admin to add a reply.
- The admin meeting detail page (`/admin/meetings/[id]`) shows the reply read-only under each topic (label "תגובת הוועד", text in `<bdi>`, wrapping), and the PDF table has a reply column (`-` when empty).

**API**
- `PATCH /api/meetings/[id]/ideas/[ideaId]` accepts `{ response_text }`. The value is trimmed and must be 1-500 characters. `null`, `""` or whitespace-only text clears the reply (not a 400). Saving sets `responded_at`; clearing sets both `response_text` and `responded_at` to null.

**Database**
- Columns `meeting_ideas.response_text` and `meeting_ideas.responded_at`, added by `supabase/migrations/20261129100000_meeting_idea_replies.sql`. A DB CHECK, `meeting_ideas_response_text_len`, requires `response_text` to be null or 1-500 characters.

**Tests**
- `tests/unit/meetings/reply.spec.ts`
- `tests/e2e/meetings/agenda-replies.spec.ts`
- `tests/e2e/meetings/admin-detail.spec.ts` (reply line and PDF column)
- `tests/api/meetings-replies.spec.ts` (gated): it WRITES to PRODUCTION. It needs `ALLOW_PROD_WRITE_TESTS=1` plus the owner's OK, and runs only after the migration is applied.

## Sharing one topic

Every topic card (parent and admin views, open or closed meeting) has a share icon. It opens WhatsApp with the topic title and the link `/<locale>/meetings/<id>?topic=<ideaId>`.

- Opening that link scrolls to the topic once and highlights it. The 15-second refresh does not scroll again.
- A `topic` value that is not in the list is ignored.
- The meeting-level share and copy buttons always send the plain meeting URL.
- There is no per-topic link preview: WhatsApp shows the meeting page's preview.

