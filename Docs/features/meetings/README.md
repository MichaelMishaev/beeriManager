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

## UI (redesign 2026-11-29)

The public page (`/[locale]/meetings/[id]`, parent and admin views) was laid out again on its own small design system, with motion. Behaviour from the sections above is unchanged unless this section says otherwise; **where the look or layout described above differs, this section wins** (the like button is now a vote box, the admin filter tiles and the legend line are now one toolbar, the form is a collapsed composer). `/admin/meetings/[id]` and its PDF were not touched.

Spec: `docs/superpowers/specs/2026-11-29-meeting-topics-redesign-design.md`. Plan: `docs/superpowers/plans/2026-11-29-meeting-topics-redesign.md`.

Page order, both views: navy banner (title, date, countdown chip, live dot) → composer card → sticky toolbar (sort chip, status filter chips with counts, ⓘ) → topic cards. Parents get a floating "כתיבת נושא" button; the admin gets the undo toast and the bottom share bar. Once the banner scrolls away a compact navy bar with the title takes its place and the toolbar sticks below it.

### Tokens

All tokens are additive and namespaced `ag` in `tailwind.config.ts` (`colors.ag.*`, `borderRadius.ag-*`, `boxShadow.ag-*`, two keyframes). No other page uses them and no global token changed. Motion constants are in `agenda/motion.ts`.

| Role | Token | Value | Used for |
|---|---|---|---|
| Brand | `ag-navy` / `ag-navy-700` / `ag-navy-600` | `#003153` / `#0B4468` / `#02436C` | primary buttons, banner, "טופל", selected chips, rank badge / hover / banner gradient end |
| Agree, focus | `ag-teal` | `#0D98BA` | focus ring, fresh-card ring, like ring burst, "בטיפול" dot |
| | `ag-teal-600` | `#0A7F9C` | **liked vote box fill**, link buttons on white, keyboard focus outline |
| | `ag-teal-700` | `#075E74` | "בטיפול" and "שלך" text; link buttons on a sunken fill ("עריכה" / "מחיקה" in the reply bubble, "שינוי" in the name row), where teal-600 is about 4.1:1 |
| | `ag-teal-50` / `ag-teal-100` / `ag-teal-300` | `#E7F6FA` / `#CDEEF5` / `#5CC4DE` | "בטיפול" chip and "שלך" fill / "בטיפול" segment thumb / "בטיפול" dot on navy |
| Sky | `ag-sky` / `ag-sky-100` | `#87CEEB` / `#CFE6F0` | banner eyebrow, "טופל" dot on navy / banner meta text |
| New, attention | `ag-sun` / `ag-sun-50` / `ag-sun-600` / `ag-sun-700` | `#FFBA00` / `#FFF5D6` / `#B77900` / `#6B4700` | countdown chip tint, "חדש" dot on navy / "חדש" fill / "חדש" dot / "חדש" text |
| Gold | `ag-gold` | `#FFD27A` | admin eyebrow, countdown chip text, undo button |
| Live | `ag-live` | `#4ADE80` | the "מתעדכן" dot |
| Surfaces | `ag-canvas` / `ag-surface` / `ag-sunken` | `#F2F5F7` / `#FFFFFF` / `#EEF2F5` | page / cards / tracks, read-only vote box, reply bubble |
| Lines | `ag-line` / `ag-line-strong` | `#E2E8EC` / `#C9D4DB` | hairlines / field and chip borders |
| Text | `ag-ink` / `ag-ink-2` / `ag-ink-3` | `#0F1E28` / `#3B4B56` / `#66757F` | primary / secondary / meta |
| Feedback | `ag-danger` / `ag-success` / `ag-success-50` | `#B3261E` / `#12805C` / `#E4F4EC` | errors / sent banner |
| Radius | `rounded-ag-sm` / `-md` / `-lg` | 10 / 14 / 20px | small buttons / fields, buttons, segments / cards |
| Elevation | `shadow-ag-1` / `-2` / `-3` | see config | resting card / open composer and fresh card / floating button, toast |
| Duration | `DUR.fast` / `base` / `slow` / `list` | 0.14 / 0.22 / 0.36 / 0.46s | press / fades, compact bar / open-close, banners / list reorder |
| Easing | `EASE_OUT` | `[0.16, 1, 0.3, 1]` (re-exported from `components/ui/motion`) | anything that appears or resizes |
| Spring | `SPRING` | stiffness 500, damping 35 | anything that changes place: segment thumb, sort icon, floating button, toast |
| Keyframes | `animate-ag-pulse` / `animate-ag-shake` | 2.2s loop / 380ms | live dot / field error |
| Layout | `COMPACT_BAR`, `BELOW_COMPACT_BAR` | `3.25rem + safe-area-inset-top` | compact bar height / sticky offset of the toolbar |

Type sizes: 23px title, 16px topic and inputs, 15px buttons, 13.5px chips, 13px meta, 11–12.5px captions.

### Primitives and page parts

Primitives, in `src/components/features/meetings/agenda/ui/`:

| File | Exports | Responsibility |
|---|---|---|
| `Button.tsx` | `Button`, `buttonVariants` | Variants `primary`, `quiet`, `outline`, `link`; sizes `sm` 44px, `md` 46px, `lg` 50px full width. |
| `Chip.tsx` | `Chip` | Toggle chip (`aria-pressed`) with an optional status dot and count. 38px pill inside a 44px button. |
| | `SortChip` | One chip that flips between חדשים and הכי חשובים (`data-testid="sort-chip"`, `data-sort`). |
| `Segmented.tsx` | `Segmented` | Three-option control with a sliding thumb (shared `layoutId` per `groupId`), so it mirrors in RTL/LTR by itself. Used for the admin status control. |
| `VoteBox.tsx` | `VoteBox` | The parent's "גם לי חשוב" box (64px wide, min 78px tall): open, liked, or read-only (`aria-disabled`). Keeps `like-button` / `like-count`. |
| | `AdminStat` | The admin's read-only parent count with the rank badge. Keeps `like-chip` / `rank-badge`. |
| | `RollingNumber` | A count whose digits roll up or down; a screen reader gets the plain value. |
| `StatusChip.tsx` | `StatusChip`, `StatusDot` | The status pill and its dot. |
| | `STATUS_ORDER`, `STATUS_TONE` | The one place for status order and per-status colours (chip, dot, dot on navy, segment thumb). |
| `Collapse.tsx` | `Collapse` | Opens and closes children by height + opacity, pushing what follows down. When `useReducedMotion()` is true it mounts already open and closes with duration 0. The box carries `data-collapse` for tests. |
| `styles.ts` | `FOCUS_RING`, `FOCUS_RING_ON_DARK`, `SURFACE`, `SCROLL_CLEAR` | Shared class strings: the keyboard focus outline (2px solid `ag-teal-600`, 2px offset; white on the navy banner and the dark undo toast), the card surface, and the scroll margin that keeps a focused field clear of the sticky bars. |

Page parts, in `src/components/features/meetings/agenda/`:

| File | Responsibility |
|---|---|
| `AgendaHeader.tsx` | The navy banner (`div role="banner"`): eyebrow, share button (parent only), title, date, countdown chip, live dot; plus the compact bar, shown by an IntersectionObserver sentinel (no scroll listener). The compact bar's title is `aria-hidden`: the `h1` already says it. |
| `AgendaToolbar.tsx` | The sticky row: sort chip, filter chips with counts (group "סינון לפי סטטוס"), and the ⓘ button that opens the status meanings in a `Collapse` under the row. |
| `AgendaStates.tsx` | `AgendaSkeleton` (first load) and `AgendaMessage` (not found / load error), both with a back button. |
| `BackButton.tsx` | The back button in the banner, the compact bar, the skeleton and `AgendaMessage` (see behaviour rules). |
| `useStatusFilter.ts` | The status filter for both views: `filter`, `visibleIdeas`, `counts`, and `keep(id)` (see behaviour rules). |
| `TopicCard.tsx` | One card: a two-column grid, vote box (or admin stat) on the inline-start side, body beside it, then full-width status control and reply. |
| `TopicForm.tsx` | The composer: one line until the topic field is focused, then the whole form. A tap anywhere on the collapsed row (padding and pen badge included) focuses the field. `variant` is `parent` or `admin`. |
| `motion.ts` | The motion constants above. |

Pure helpers: `meetingCountdown` in `src/lib/meetings/date.ts`; `filterIdeas` and `countByStatus` in `src/lib/meetings/agenda.ts`.

### Motion

State changes first, motion follows. Nothing runs longer than about 460ms except the 5s undo countdown.

| What | Trigger | Motion |
|---|---|---|
| Cards reorder | sort or filter change, poll re-sort | position glide, 460ms `EASE_OUT` (`layout="position"`, `AnimatePresence mode="popLayout"`) |
| Card enters / leaves | new topic, filter | in: fade from −10px and scale .98, 360ms; out: fade and scale .98, 220ms |
| Fresh or linked card | send, `?topic=` link | 2px teal ring + `shadow-ag-2`, removed after 4s |
| Like | tap | digits roll 260ms; thumb pops (`fb-like-pop`, 420ms); one ring burst 440ms; fill crossfade 200ms |
| Sort chip | tap | icon turns 180°, spring |
| Filter chip | tap | fill and text crossfade 200ms |
| Status segment | tap | thumb slides to the new segment, spring; label colour crossfades |
| Composer, status meanings, reply composer | open, close | height + opacity, 360ms `EASE_OUT` (`Collapse`) |
| Sent banner | send | drops in from −8px; the check draws |
| Field error | failed validation | shake, 380ms |
| Undo toast | status change | springs up from +24px; a countdown bar shrinks linearly over 5s |
| Floating write button | scroll past 260px | springs in and out |
| Jump to the composer | tap on the floating button | page scrolls to the top in 460ms; the reader's own scroll cancels it |
| Compact bar | banner leaves the screen | slides down, 220ms `EASE_OUT` |
| Live dot | always | soft pulse |
| Skeleton | first load | pulse |
| Press feedback | buttons, chips, vote box | scale .93–.97 on `:active`, about 150ms |

**Reduced motion.** The whole app sits in `<MotionConfig reducedMotion="user">` (`src/components/providers.tsx`), so with "reduce motion" on, framer-motion skips transforms and layout animation. CSS keyframes (`ag-pulse`, `ag-shake`, `fb-like-pop`, the skeleton pulse) are all behind `motion-safe:`. `Collapse` (composer, status meanings, reply composer and thread) checks `useReducedMotion()` itself and opens and closes at once, because framer-motion's reduced mode does not stop height or opacity. The jump scroll checks `prefers-reduced-motion` itself and jumps at once. See the first known deviation for what still animates.

### Behaviour rules

- **Back works like the phone's Back button** (added 2026-11-30). With history in the tab it goes back; on a page opened straight from a WhatsApp link that is the home page, which `BackToHomeGuard` puts underneath. A tab with no history (the admin list opens this page in a new tab) goes to `/admin/meetings/[id]` for the admin (`/admin/meetings` when the list is missing or failed to load) and to the home page for parents.
- **A status change under an active filter keeps the card.** The admin changes a status while a filter chip is on; the card stays where it is, showing its new status, until the filter or the sort changes. Polls and undo do not remove it. The toolbar counts update at once. `useAdminControls` calls `keep(id)` on `useStatusFilter`, which holds the kept ids and clears them on a filter or sort change. Without this the next card's status control would slide under the admin's finger and the reply nudge would open on a card that just left.
- **The meeting date never locks the page.** Open or closed is `isMeetingOpen` only (`is_open` and `status === 'open'`). An open meeting whose date has passed still takes topics and likes.
- **The countdown chip shows only from today to 14 days ahead**: "היום", "מחר", "בעוד N ימים". Nothing for a past date, a date further away, or a bad value. Days are calendar days in Israel (`meetingCountdown`).
- **Your own like never re-sorts the list.** The count rolls; the card moves only on the next poll or a sort change.
- **The reply nudge after "טופל" never takes focus.** The composer opens under the card but the keyboard stays down, so it does not cover the undo toast. Undo closes the nudge if nothing was typed.
- **Read-only vote boxes are not buttons to press.** On a closed meeting or a טופל topic the box is sunken grey, `aria-disabled`, and its caption is "תמכו".
- **The composer never closes itself.** Only ✕ and Escape fold it back to one line; losing focus does not, even when it is empty. A fold moves every card below it by about 270px, and the tap that took the focus (a like, an admin status button) would land on nothing. ✕ keeps what was typed: the draft stays in the one-line field and is there when it opens again. Escape folds it only while the topic is empty. A draft survives polls.
- **Sending a topic under a filter that would hide it resets the filter.** A new topic is "חדש". If the active filter is "בטיפול" or "טופל", it goes back to "הכול" before the topic is added, so the topic really is first in the list, as the sent banner says. "הכול" and "חדש" stay as they are.
- **Focus goes back to the card when the reply composer closes.** After cancel, Escape or a published reply, focus moves to the card's "תגובה" button, or to "עריכה" under the reply (both carry `data-reply-trigger`). A nudge composer nobody focused, and a composer closed from outside (undo, another card's composer opening), move no focus.
- **Keyboard focus is a solid outline, not a halo.** 2px `ag-teal-600`, 2px offset: about 4.3:1 on the canvas and 4.6:1 on white (WCAG 1.4.11 asks for 3:1). The class string writes the style as `[outline-style:solid]`, because tailwind-merge drops a bare `outline` next to `outline-2`. Text fields keep their own teal border and soft ring.
- **Tokens only.** Agenda components use `ag` token classes, never a raw hex colour. `tests/unit/meetings/tokens.spec.ts` reads `MeetingAgendaPage.tsx` and everything under `agenda/` (except `SortToggle.tsx`, which belongs to the admin page) and fails on any `#rgb` / `#rrggbb`.
- **No `<header>`, `<nav>` or `<footer>` on this page**: the meetings layout hides them. The banner is a `div role="banner"`.
- **Test ids kept from before**: `topic-card` (+ `data-idea-id`), `like-button`, `like-count`, `like-chip`, `rank-badge`, `undo-bar`, `reply-thread`, `share-topic`, `meeting-date`; ids `#topic-input`, `#name-input`, `#reply-input`. New: `sort-chip`, `agenda-toolbar` (`data-stuck`), `toolbar-chips`, `countdown-chip`, `compact-bar`, `agenda-skeleton`, `topic-title`, and `data-fresh="true"` on a fresh or linked card.

### Copy changes

- New keys under `meetingAgenda`: `header.whenToday`, `whenTomorrow`, `whenInDays`, `live`, `back`; `list.sortAria`, `list.legendAria`; `like.readonlyCaption`, `like.parentsCaption`; `form.newTopicTitle`, `form.close`; `reply.composerTitle`, `editTitle`, `official`.
- `like.parentsCaption` is an ICU plural (he: הורה / הורים; ru: родитель / родителя / родителей).
- The Russian `like.readonlyCaption` is "Голоса", chosen to fit the 64px box on one line.
- Changed values: `reply.send` "פרסום תשובה", `reply.replyButton` "תגובה", `reply.publicNote` "גלויה לכל ההורים שיש להם את הקישור".
- Kept in the files but no longer rendered: `list.title`, `list.likeHint`, `reply.marker`, `reply.adminBadge`.

### Test map

| Spec | Covers |
|---|---|
| `tests/e2e/meetings/agenda-parent.spec.ts` | Parent flows: validation, send, remembered name, "שלך", Enter, counter, 16px / 44px sizes, optimistic likes and rollback, like queue, own like does not reorder, sort, 60 topics across sort and filter, closed meeting, 429, floating button, RTL/LTR, `<bdi>` byline. |
| `tests/e2e/meetings/agenda-admin.spec.ts` | Admin view: default sort with ranks and counts, filter chips, **status change under a filter keeps the card**, status PATCH and undo, failed status rollback, copy link, collapsed composer, no like calls. |
| `tests/e2e/meetings/agenda-replies.spec.ts` | Reply bubble for parents; admin reply, edit, delete, empty-reply block, the "טופל" nudge (opens, does not focus, "לא עכשיו", undo closes it), focus returns to "תגובה" / "עריכה" when the composer closes, draft survives a poll, one composer at a time, 320px Russian layout. |
| `tests/e2e/meetings/agenda-share.spec.ts` | Per-topic share, `?topic=` scroll and highlight (both views), no second scroll on refresh, unknown topic ignored, meeting share drops the topic. |
| `tests/e2e/meetings/agenda-layout.spec.ts` | Banner: countdown chip, live dot, past open meeting keeps the form, compact bar, skeleton. Back button: direct landing, previous page, new tab (admin), compact bar, not-found state. Toolbar: parent filters, empty filter, ⓘ opens the meanings and is visible without scrolling (he, ru), compact bar above the stuck toolbar. Composer: one line, expands, only ✕ and Escape close it and the draft is kept, a like tapped while it is open lands and nothing moves, the whole collapsed row opens it, sending under "בטיפול" resets the filter to "הכול" (and "חדש" stays), survives a poll, focused field not under the bars. Keyboard focus outline (teal on light, white on the banner); `aria-controls` on ⓘ. Russian mirrors the card; no horizontal scroll at 320px in Russian (parent, open composer, admin with the reply composer open); vote-box captions fit. |
| `tests/e2e/meetings/agenda-motion.spec.ts` | The main parent and admin flows with `reducedMotion: 'reduce'`: like, sort, composer, floating button, undo toast, every card ends at full opacity, and the composer's `Collapse` is at its full height and opacity 1 in the first frame after the field takes focus (measured inside the page). |
| `tests/unit/meetings/agenda.spec.ts` | Schema, `sortIdeas`, `canLike`, `isMeetingOpen`, merge helpers, `filterIdeas` (order, kept id), `countByStatus`. |
| `tests/unit/meetings/date.spec.ts` | `meetingCountdown` (today, tomorrow, up to 14 days, far, past, invalid, Israel midnight) and the date helpers. |
| `tests/unit/meetings/i18n-keys.spec.ts` | `meetingAgenda` keys are exactly `AGENDA_KEYS` in he and ru. Add every new key to that list. |
| `tests/unit/meetings/tokens.spec.ts` | The no-raw-hex guard. |
| `tests/unit/meetings/reply.spec.ts`, `share.spec.ts`, `voter.spec.ts`, `rate-limit.spec.ts` | Unchanged by the redesign. |

### Known deviations from the spec

- **Opacity fades still run under reduced motion.** framer-motion's `reducedMotion="user"` stops transforms and layout animation, not opacity, so an entering or leaving card, the sent banner, the undo toast and the floating button still fade (220–360ms) without moving. CSS colour crossfades (150–200ms) also still run. The undo countdown bar is a transform, so it is skipped: the toast shows without the shrinking line. `Collapse` is instant.
- **Liked fill is `ag-teal-600`, not `ag-teal`.** White on `#0D98BA` is about 3.4:1; on `#0A7F9C` it is about 4.6:1 (AA).
- **The ⓘ button is pinned outside the chip scroller**, as a fixed trailing button, and the chips fade at the end side as a scroll cue. In the scroll row it was off-screen at 390px.
- **The "kept visible" set lives in `useStatusFilter`**, not `useAdminControls` as the spec wrote.
- **Compact bar slides in 220ms** (`DUR.base`), not 300ms. Fill crossfades are 200ms, not 220ms. The like ring burst is 440ms.
- **The floating button appears after 260px** (`JUMP_SCROLL_PX`, unchanged), not "about 300px".
- **Entering cards come from −10px** (above) with a small scale, in every case; the spec had filtered-in cards rise from below.
- **No `Card`, `Field` or `Toast` primitive.** The card surface is the `SURFACE` class string, field styles live in `TopicForm`, and the undo toast is `UndoBar` in `AdminControls.tsx`. `Button` has an extra `sm` (44px) size.
- **Extra tokens** beyond the spec's table: `ag-navy-600`, `ag-teal-300`, `ag-teal-700`, `ag-sky-100`, `ag-sun`, `ag-sun-600`, `ag-gold`, `ag-live`.
- **No `header.whenPast` key.** The spec's copy list has it ("התקיים"), but the spec also decided that past dates show nothing, so the key was never added. `list.sortAria` was added for the sort chip's accessible name.
- **Captions.** The admin caption is singular for one parent ("הורה"). The enabled Russian caption "Мне тоже важно" wraps onto two lines between words; read-only and admin captions stay on one line.
- **Sticky offset is read once at mount**, so a safe-area change on rotation is not picked up; and the open status-meanings panel is part of the sticky row, so it stays pinned over the list while open.

## Code map

- `src/lib/meetings/agenda.ts` — constants, the submission schema, `sortIdeas`, `canLike`, `isMeetingOpen`, merge helpers (pure).
- `src/lib/meetings/voter.ts` — voter cookie signing and reading.
- `src/lib/meetings/rate-limit.ts` — the limiter and the four limiter instances.
- `src/components/features/meetings/MeetingAgendaPage.tsx` — both views.
- `src/components/features/meetings/agenda/` — `TopicForm`, `TopicCard`, `SortToggle`, `AdminControls`, `useAgenda` (load, poll, likes, status), `useAdminControls` (undo, reply composer), `useStatusFilter` (filter, counts), `api.ts`, `deviceMemory.ts`; the redesign's primitives are in `agenda/ui/` (see "UI (redesign 2026-11-29)").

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

