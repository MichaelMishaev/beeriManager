# Topics for the school management — mobile-first page with "גם לי חשוב" likes

**Date:** 2026-11-29
**Status:** Approved by the user on 2026-11-29 ("approved, all recommended")
**Builds on:** `2026-05-17-meeting-agenda-design.md` (the existing meeting agenda page, live at `/[locale]/meetings/[id]`)
**Mock:** "1 משופר · נוח לנייד (הנבחר)" on the design canvas, https://claude.ai/artifact/YbegwGK27ywcx7pC9ftz7W#artboard-OnePageMobile

## 1. Intent

The committee head sends one link in the parents' WhatsApp group. Parents open it and write a topic they want raised with the school management. Everyone with the link sees all topics. Parents tap **"גם לי חשוב"** (important to me too) on topics they agree with, so the head can see which issues really matter to most parents. Only the head (logged in) changes a topic's status. It must be very easy to use on a phone.

> User's words: "parents who open link must insert name, and question/subject, i set the status, create easy ui/ux, mobile first" and "for each idea add like button, i must see the really important issues that all agree about it".

## 2. Goals

- **Parent:**
  - Two required fields, name and topic/question, then one tap to send.
  - Their new topic shows at the top marked "שלך" (yours).
  - One like per topic, which can be taken back.
- **Everyone with the link** sees every topic: text, name, time, status and like count.
- **Admin** (same URL, logged in):
  - Sees topics ranked by likes ("הכי חשובים", most important) by default.
  - Changes the status with one tap (חדש / בטיפול / טופל) and can undo.
  - Filters by status and shares the link.
- **Comfortable on a 375–390px phone:**
  - A compact header.
  - The send button stays visible with the iOS keyboard open.
  - Targets of at least 44px and inputs of 16px or more.

## 3. Non-goals

- Comments or answers from the management.
- Categories.
- Parents editing or deleting topics.
- Anonymous topics.
- Notifications.
- Accounts or login for parents.
- Downvotes.

## 4. Anti-goals

- A form with more than two fields.
- Any login step for parents.
- Breaking existing meeting links or existing topics.
- Likes so easy to fake that the ranking means nothing. See 7.4 for the honest limit.

## 5. Constraints

- Next.js 14 App Router, strict TypeScript, Supabase. The server client (service role) is used in API routes only.
- i18n: he + ru. No hard-coded UI text. RTL. Mobile-first.
- `meeting_ideas.title` is `VARCHAR(200)`. Polling every 15s already exists.
- **Local dev points at the production database.** Migrations and write tests touch real data (see the memory note `local-dev-hits-prod-db`). Every database change needs the user's explicit OK and a backup first (`npm run db:backup`).
- Never delete data from the database. The migration only adds things.

## 6. Approaches considered

1. **Extend the existing meeting agenda page and add a likes table.** **Picked by the user ("option 1, extend it").** It reuses public link access, the name + topic form, statuses, the admin PATCH route, polling and WhatsApp share. Likes need one new table.
2. A new standalone feature (`principal_topics` + its own likes). Cleaner naming, but it duplicates the API, admin pages and share flow that already exist.
3. Likes as a plain counter column, with "one per device" enforced only in the browser's `localStorage`. Simplest, but anyone can inflate a count by clearing storage or calling the API in a loop. Rejected because the ranking is the whole point.

### Like de-duplication options (open decision D1)

- **a. One per device (recommended).** The server issues an anonymous random ID in an HttpOnly cookie. A database unique key on `(idea_id, voter_key)` blocks double likes. A determined person can still like again from a private window or a second phone. There is no friction for parents.
- **b. One per name.** Tapping "like" uses the remembered name, and each name gets one like per topic. People can see who agreed, and likes feel more "real". But names are self-declared (anyone can type any name), and a parent must have typed a name first.
- **c. Both.** The device cookie, plus names shown as "דנה, אורי ועוד 12".

## 7. Design

### 7.1 Parent view (`src/components/features/meetings/MeetingAgendaPage.tsx`)

- **Header** (~68px): "ועד ההורים", the meeting title, and a WhatsApp share icon button.
- **Form card:**
  - **Name:**
    - `autocomplete="name"`, `enterkeyhint="next"`, max 100.
    - After the first successful send, the name is remembered on the device (`localStorage`, key `beeri.meeting.submitterName`) and shown as "שולח/ת בשם X · שינוי".
  - **Topic:**
    - 2–200 characters, `enterkeyhint="send"`, and Enter sends.
    - A counter appears when 40 or fewer characters are left.
  - **Errors:** an inline error under each field, and focus moves to the first invalid field.
  - **Send button:** full width, 54px, labelled "שליחה".
  - **Privacy note:** "השם והנושא גלויים לכל מי שקיבל את הקישור".
- **After sending:**
  - A success banner.
  - The topic field clears and the name is kept.
  - The new topic sits at the top with a "שלך" mark and a highlight. The device knows its own topics by the IDs the POST returned, kept in `localStorage`.
- **List:**
  - A sort control with "חדשים" (default) and "הכי חשובים". Newest-first is the parent default, so new topics get seen and liked.
  - Each card shows:
    - The topic.
    - Name · time.
    - A status chip. Dots differ in shape and lightness.
    - A **"גם לי חשוב"** toggle button with a thumbs-up icon and the count. It's at least 44px, uses `aria-pressed`, and its aria-label includes the count.
  - A one-line status legend and "מתעדכן אוטומטית" (updates automatically).
  - The hint "לחצו ״גם לי חשוב״ על נושאים שחשובים גם לכם".
- **Topics marked טופל:** the count is shown and the like button is disabled.
- **Floating "כתיבת נושא" pill:** appears after scrolling about 260px down. It scrolls back up and focuses the topic field.
- **Closed meeting** (`is_open` false, or status not `open`):
  - The form is replaced by a notice.
  - Likes are disabled too. *Builder may confirm with the user.*

### 7.2 Admin view (same page, `isAdmin` from the cookie, as today)

- **Filter tiles** pinned under the header (הכול / חדש / בטיפול / טופל) with counts.
- **Sort control** with "הכי חשובים" (default) and "חדשים". It sorts inside the active filter. Ties break by newest first.
- **In "הכי חשובים" order,** each card shows its rank (1, 2, 3…) and a prominent like count, e.g. "14 הורים".
- **Each card** has a 3-segment status control, 48px high.
  - A change is sent immediately, and "הסטטוס שונה ל״X״ · ביטול" shows for 5s.
  - Undo sends the previous status back.
- **Bottom bar:** "שליחת הקישור בוואטסאפ" and "העתקה" (uses `navigator.clipboard`).
- **Admin liking:** the admin **can't like**. They see a count chip only (thumbs-up icon + "14 הורים", or "הורה אחד" for 1), so the head's own opinion doesn't inflate "what parents agree on". This matches the mock. The API enforces it too: the like route returns 403 when the request has a valid admin `auth-token`.
- **Admin form:** the parent form is collapsed behind one "הוספת נושא" row.
- **Existing admin pages:** the page at `/admin/meetings/[id]` gains a likes count per topic and the "הכי חשובים" sort. PDF export lists topics by likes.

### 7.3 Data (new migration in `supabase/migrations/`, additive only)

```sql
CREATE TABLE public.meeting_idea_likes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id     UUID NOT NULL REFERENCES public.meeting_ideas(id) ON DELETE CASCADE,
  voter_key   TEXT NOT NULL,          -- anonymous device id (option a)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (idea_id, voter_key)
);
ALTER TABLE public.meeting_ideas ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0;
-- trigger keeps likes_count in sync on INSERT/DELETE of meeting_idea_likes
ALTER TABLE public.meeting_idea_likes ENABLE ROW LEVEL SECURITY;   -- no policies: only the service role (API) can touch it
```

- `discussion_status` keeps its stored values `pending` / `discussed` / `decided`. Only the labels change (D2).
- `likes_count` is a denormalized column, so list queries and sorting stay one query.

### 7.4 API

- `GET /api/meetings/[id]/ideas`:
  - Also returns `likes_count` per idea and, per idea, `liked_by_me`, based on the voter cookie.
  - It must stay `force-dynamic` and uncached.
- `POST /api/meetings/[id]/ideas`:
  - Requires `submitter_name` (trimmed, 1–100) and `title` (trimmed, 2–200).
  - `is_anonymous` is ignored and the name is always stored. Today the name is optional and silently dropped when `is_anonymous` is true.
- **New** `PUT /api/meetings/[id]/ideas/[ideaId]/like`:
  - Body `{ liked: boolean }`.
  - Sets or clears this device's like and is idempotent.
  - Returns `{ likes_count, liked }`.
  - Rejects with 403 when the idea is `decided` or the meeting is closed, and 404 when the idea isn't in that meeting.
- **Voter cookie:**
  - On the first like request without one, the server creates a random UUID and sets it as `beeri_voter`: HttpOnly, Secure, SameSite=Lax, path `/`, 1 year.
  - It is not personal data and is not linked to the name.
- **Basic abuse limit:** at most 30 like changes per minute per voter key. A simple in-memory or database check is enough. *Builder's call on the mechanism.*
- **Honest limit:** without accounts, someone can like again from a private window or a second device. The cookie and the unique key stop casual repeats, not a determined person.

### 7.5 Client behaviour

- **Like toggle:**
  - Optimistic: the count and pressed state change at once, then roll back if the request fails, with a toast.
  - Taps are debounced so a double-tap sends one request.
- **Polling:** every 15s, as today. Polling must not overwrite an in-flight optimistic like.
- **Stable order:** in "הכי חשובים", a parent's own like changes the count at once, but the card **doesn't jump** under their thumb. The list is re-sorted on the next poll or when the sort is changed. *(Claude's call; the mock re-sorts immediately.)*
- **After sending,** the parent's sort switches to "חדשים", so their new topic really is first, as the banner says.
- **Liked, then closed:** if a liked topic becomes טופל, its button shows muted and disabled, not pressed.

### 7.6 Internationalisation

- All page text moves to `messages/he.json` + `messages/ru.json` under a new `meetingAgenda` namespace.
- Dates use date-fns `he`/`ru`.
- Russian label for "גם לי חשוב": "Мне тоже важно".

### 7.7 Testing

- **UI:** a Playwright spec in `tests/e2e/meetings/`, with a mobile viewport (390×844), an RTL check, and `GET`/`POST`/`PUT`/`PATCH` stubbed with `page.route`. It writes nothing to the production database.
- **Covers:**
  - Validation.
  - Send and remembered name.
  - The "שלך" mark.
  - Like toggle, optimistic rollback, and disabled on טופל.
  - Sort defaults: parent "חדשים", admin "הכי חשובים".
  - Admin filter, status change and undo.
- **API checks** (duplicate like → still 1, closed meeting → 403) run only against a `test-`-titled meeting created for the test and deleted by exact ID afterwards. They need the user's OK because they write to the production database.

### 7.8 Docs

- Create `Docs/features/meetings/README.md`.
- Add a `Docs/bugs/bugs.md` entry for the optional-name bug.
- `features.json` doesn't exist in the repo. Create it only if the user wants it.

## 8. Decisions (all approved as recommended, 2026-11-29)

**Resolved:** D1 = a (one like per device, via cookie + unique key); D2 = switch labels everywhere to חדש / בטיפול / טופל; D3 = "טופל · נסגר"; D4 = yes, additive migration on production after `npm run db:backup`; D5 = yes, enable RLS (public read only, writes through the API) in this work, after a live check; D6 = a (neutral page copy, meeting title carries the context).

### Original options

- **D1 — duplicate-like protection:** a, b or c (section 6). *Recommendation: a, one per device.*
- **D2 — status labels:** switch everywhere to חדש / בטיפול / טופל? That also renames them on existing committee-meeting pages and on the admin meeting page. Or keep ממתין / נדון / הוחלט? *Recommendation: switch.*
- **D3 — what "טופל" (done) promises parents:** the legend currently says "טופל · נסגר" (closed).
- **D4 — migration on production:** the new table and column are added to the live database (backup first). This needs an explicit OK when the plan reaches that step.
- **D5 — the security gap (separate):** migration `020_fix_meetings_rls.sql` disables RLS on `meetings` and `meeting_ideas` while the anon key is public. Anyone could change topics, statuses or `likes_count` directly. The fix: enable RLS with public read only, and keep all writes through the API. It needs a live check first. *Recommendation: do it in this work*, because likes are worthless if `likes_count` can be edited directly.

- **D6 — wording on other meetings:** the same page also serves existing committee-meeting agendas, and `meetings` has no "type" column. Options:
  - **a. Neutral copy (recommended).** The field label is "מה תרצו להעלות?", the legend is "בטיפול · בטיפול הוועד", and the WhatsApp text is generic. The meeting **title** carries the context: the head names it "נושאים לשיחה עם ההנהלה". No schema change, old links still read correctly, and likes work on every meeting.
  - **b. Every meeting becomes a "topics for the management" list.** Old committee links will then show management wording.
  - **c. A `meetings.kind` column** with two copy sets. This is an extra production change plus a selector in `/admin/meetings/new`.

## 9. Calls made by Claude (correct any)

- Gender-neutral "ההנהלה" (the management) and "גם לי חשוב" (important to me too).
- Parent sort defaults to newest; admin sort defaults to most liked.
- Likes can be taken back.
- The admin sees counts but can't like.
- Rank is the position inside the current admin filter.
- A parent may like their own topic.
- Likes are frozen on טופל and on closed meetings.
- The name and own topic IDs are remembered per device.
- Enter sends.
- Undo is a second PATCH.
- Tests stub the network.
- Implementation is done by Fable agents, as the user asked.

## 10. Left to the builder

- Component split.
- React Query vs the current fetch + `setInterval`.
- The rate-limit mechanism.
- Trigger vs RPC for `likes_count`.
- Exact Russian copy beyond the key labels.
