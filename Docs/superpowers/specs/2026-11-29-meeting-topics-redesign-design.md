# Meeting topics page — UI/UX redesign (mobile-first, design system, motion)

**Date:** 2026-11-29
**Status:** Draft, waiting for the user's approval
**Builds on:** `2026-11-29-meeting-topics-mobile-design.md` (likes, statuses, admin view), `2026-11-29-meeting-topic-responses-design.md` (public replies), and `2026-11-29-meeting-topic-share-design.md` (topic links). Every behaviour those specs define stays; this spec changes layout, look and motion.
**Base commit:** `b0c1439` (another session's final-review fixes, local and not pushed yet).
**Approved mockup:** `.superpowers/brainstorm/57966-1795979610/content/redesign-v1.html`. It's local and gitignored; open it in a browser to tap through. The user's verdict on it was "good".
**Page:** `/[locale]/meetings/[id]`. The same URL serves the parent view, and the admin view when an admin `auth-token` cookie is set.

## 1. Intent

The user's words: *"improve its ui ux, must be easy to use on mobile, must be modern design, use systems design and animation."* On the admin reply composer screenshot they wrote *"bad ux"*. When given the choice they picked **"Rework layout"** over "same layout, new skin".

Parents open this page from a WhatsApp link on a phone. They write a topic for the school management and tap "גם לי חשוב" on topics they agree with. The committee head (admin) ranks topics, sets each one's status and posts public replies. The page works today, but on a phone it feels dated and crowded.

**Problems found in the audit** (390×844, real meeting `9ff800db…` plus stubbed data):

1. **The closed-list notice** is a plain white box that reads like a broken form.
2. **On a closed meeting the like buttons** look almost the same as active ones, so parents tap and nothing happens.
3. **The status legend** is a cramped line of 12px text that repeats the chips.
4. **There's no sense of time.** A past meeting date looks the same as an upcoming one.
5. **In the admin view**, header + 4 filter tiles + sort + notice come before the first topic, which starts about 35% down the screen.
6. **The admin's "0 הורים" outlined pill** looks like a button but does nothing.
7. **Nothing moves.** Sort, status and likes all snap.
8. **Inconsistent shapes:** radii of 10, 12, 13, 14 and 16px, flat cards, about 40 raw hex values typed into 8 components, and no tokens.
9. **The reply composer** (the user's screenshot):
   - The text is squeezed by the thread line, avatar and a 46px round send button, so a short placeholder wraps.
   - There are two focus rings.
   - "לא עכשיו" sits under an unlabelled icon.
   - The "visible to everyone" note wraps.

## 2. Goals

- **Parent:** writing a topic starts from one obvious line and stays one screen away. "גם לי חשוב" is one large tap on the thumb side of the card. The state of a topic (new, in progress, done, replied) can be read at a glance.
- **Admin:** topics start high on the screen. Status is still one tap, with a visible sliding selection and undo. The reply composer is comfortable on a phone.
- **A real design system:**
  - one token set (colour roles, radius scale, elevation, type scale, motion);
  - shared primitives that both views use;
  - no raw hex values in the agenda components.
- **Motion that explains change.** It shows what moved, what was added and what was saved, and it never slows an action down.
- **Same behaviour as today.** Everything in §6 of the base specs keeps working.

## 3. Non-goals

- No API, database or schema changes. No change to `useAgenda` sync logic: polling, the like queue, optimistic status and reply edits stay as they are.
- No change to the global Tailwind or shadcn tokens, or to any other page's look. The admin page `/admin/meetings/[id]` and the PDF export are untouched.
- No dark mode.
- No new npm dependencies.
- No new product features beyond what the approved mockup shows: parent status filters, a relative date chip, a status-meaning panel and a live dot.

## 4. Anti-goals (a failure even if it "works")

- **A card moving under the user's thumb.** A parent's own like still never re-sorts the list. Re-sorting happens only on a sort change or a poll, as today.
- **Animation that delays or blocks input.** State changes are instant and motion follows them. No animation runs longer than about 460ms, apart from the 5s undo countdown bar.
- **Losing any existing behaviour:**
  - field validation and error focus;
  - the remembered name;
  - the "שלך" mark;
  - the `?topic=` linked-topic highlight;
  - per-topic WhatsApp share;
  - undo;
  - the reply nudge on "טופל";
  - delete confirmation;
  - character counters;
  - 429 messages;
  - the closed and decided rules;
  - Enter-to-send.
- **Worse accessibility.** Touch targets stay at least 44×44 (the hit area may be bigger than the visual). Contrast meets AA (the reason `#65676B` replaced `#BCC0C4`). `aria-pressed` and live regions stay, and reduced motion is respected.
- **Breaking RTL or LTR.** Russian (LTR) must mirror correctly, sliding pills included.

## 5. Constraints

- Next.js 14 App Router, strict TypeScript, lint and type-check clean.
- **i18n:**
  - No hard-coded UI text.
  - Every new or changed string goes into both `messages/he.json` and `messages/ru.json`, under `meetingAgenda`.
  - The existing unit test `tests/unit/meetings/i18n-keys.spec.ts` must keep passing.
- **framer-motion 12 is already in the global bundle.** `src/app/[locale]/template.tsx` uses it, and `src/components/providers.tsx` wraps the app in `<MotionConfig reducedMotion="user">`. Reuse `EASE_OUT` from `src/components/ui/motion.tsx`.
- **Local dev points at the production database.** UI tests stub every request (`tests/e2e/meetings/fixtures.ts`); nothing may write real data.
- **Another Claude session (`beerimanager-75`) has been editing these files.**
  - Before editing, send it the file list with `SendMessage` (to `beerimanager-75`) and wait for its OK.
  - If it doesn't answer within about 10 minutes, start only on files it never listed (tokens, the `agenda/ui/` primitives) and ask the user.
- **Where the work happens** (Claude's call, see §9):
  - In the main working tree on local `main` at `b0c1439`, so the dev server the user already has on `localhost:4500` shows the result.
  - Nothing is committed until the user asks.
  - Another session left uncommitted edits in `messages/he.json`, `messages/ru.json` (the `statsComplaints*` keys removed) and `FeedbackPanel.tsx`. Those are left untouched, and new keys are added only under `meetingAgenda`. At commit time the two message files will hold both changes; flag that to the user then.
- **`tests/unit/meetings/i18n-keys.spec.ts` requires an exact key match.** Its `AGENDA_KEYS` list must equal the `meetingAgenda` keys, so every new key is added to that list in the same change.
- **Tests that pin today's UI** (4 specs, 58 tests) depend on these selectors:
  - test IDs: `topic-card`, `like-button`, `like-count`, `rank-badge`, `like-chip`, `undo-bar`, `reply-thread`, `share-topic`, `meeting-date`;
  - ids: `#topic-input`, `#name-input`, `#reply-input`;
  - role and name pairs: buttons "השב", "ביטול", "הכי חשובים", "לא עכשיו", "גם לי חשוב", "שליחה"; groups "סטטוס" and "סינון לפי סטטוס"; textbox "תגובה להורים";
  - visible text: "שלך", "ועד ההורים", /השיב ·/, the hint "לחצו ״גם לי חשוב״…", and the fresh-card check `border-top-width: 2px`.

## 6. Approaches considered

1. **Rework the layout, plus a design system and motion.** *Picked by the user.* It fixes problems 1–9 at the root: the order of things on screen and component states, not only colours. It costs more test updates.
2. **Same layout, new skin.** Tokens plus motion on today's structure. Rejected: the admin "controls before content" and the read-only like confusion would stay.
3. **App-wide design system first**, then this page. Dropped: it changes every page's look, it wasn't asked for, and the app already has two competing palettes (`#00509d` royal blue in Tailwind vs `#003153` Prussian blue in about 80 files). This page uses the Prussian palette from `CLAUDE.md`, and its tokens are namespaced so they could be promoted app-wide later.

## 7. Design

### 7.1 Design system

**Tokens.** They live in a Tailwind `theme.extend` namespace `ag` (additive, so no other page changes): `colors.ag.*`, `borderRadius.ag-*` and `boxShadow.ag-*`, plus motion constants in `agenda/motion.ts`. Values are from the mockup.

| Role | Token | Value | Used for |
|---|---|---|---|
| Brand / primary | `ag-navy` (+ `navy-700` hover) | `#003153` / `#0B4468` | primary buttons, header, "טופל", selected chips, rank |
| Agree / focus | `ag-teal` (+ `teal-600` text, `teal-50`, `teal-100`) | `#0D98BA` / `#0A7F9C` / `#E7F6FA` / `#CDEEF5` | liked vote box, focus ring, links, "בטיפול" fill, "שלך" |
| Sky | `ag-sky` | `#87CEEB` | header eyebrow, dot on navy |
| New / attention | `ag-sun-50` / `ag-sun-700` (dot `#B77900`) | `#FFF5D6` / `#6B4700` | "חדש" status, upcoming-date chip |
| Surfaces | `ag-canvas` / `ag-surface` / `ag-sunken` | `#F2F5F7` / `#FFFFFF` / `#EEF2F5` | page / cards / tracks, read-only, reply |
| Lines | `ag-line` / `ag-line-strong` | `#E2E8EC` / `#C9D4DB` | hairlines / field and chip borders |
| Text | `ag-ink` / `ag-ink-2` / `ag-ink-3` | `#0F1E28` / `#3B4B56` / `#66757F` | primary / secondary / meta |
| Feedback | `ag-danger`, `ag-success`, `ag-success-50` | `#B3261E`, `#12805C`, `#E4F4EC` | errors / sent banner |

- **Radius:** `sm` 10, `md` 14, `lg` 20, pill.
- **Elevation:**
  - `ag-1` is the resting card;
  - `ag-2` is an open or focused composer and the fresh card;
  - `ag-3` is floating items (FAB, toast).
- **Type scale (px):** 23 header title · 16 topic / body / inputs (≥16 so iOS doesn't zoom) · 15 buttons · 13.5 chips · 13 meta · 12–11 captions. Font: the app's Rubik.
- **Motion tokens:**
  - durations: fast 140, base 220, slow 360ms;
  - `EASE_OUT` `[0.16,1,0.3,1]` for things that appear or resize;
  - one spring for things that change place (pills, toasts, FAB), around stiffness 500 / damping 35.

**Guard.** A unit test reads the agenda component sources and fails on any `#rrggbb` or `#rgb` literal outside the token definitions.

**Primitives** live in `src/components/features/meetings/agenda/ui/`. The exact split is the builder's call. Both views use them:

- **`Button`:** variants primary, quiet, outline, link; sizes md 46 and lg 50.
- **`Chip`:** a toggle, with an optional status dot and count.
- **`SortChip`:** toggles new and top; its icon flips.
- **`Segmented`:** a sliding thumb via `layoutId`; mirrors in RTL and LTR by itself.
- **`VoteBox`:** states `open`, `liked`, `readonly`, plus an `admin` stat state with a rank badge.
- **`StatusChip`.**
- **`Card`:** the surface shell.
- **`Field`:** input and textarea, with focus ring, error state and error shake.
- **`Collapse`:** animates height when content opens or closes.
- **`Toast`:** the undo toast, with a countdown bar.

### 7.2 Parent view (top to bottom)

1. **Large header** (navy gradient, safe-area aware):
   - the eyebrow "ועד ההורים", and the share button (44px) on the end side;
   - the title at 23px with balanced wrapping;
   - a meta row: the full date (`MeetingDate`), a **relative date chip**, and a **live dot** "מתעדכן" that pulses.
   - The chip is for **upcoming dates only**: "היום", "מחר", or "בעוד N ימים" when the meeting is 2–14 days away. It shows nothing for past dates or dates more than 14 days away.
   - It's computed on the Israel day via `lib/meetings/date.ts`, as a pure function with a unit test.
   - **The date never locks anything.** The page stays open or closed by the server's rule only (`isMeetingOpen`: `is_open` and `status === 'open'`). So an open meeting whose date has passed still accepts topics, with no contradicting chip.
2. **Compact bar.** When the large header scrolls away, a sticky blurred navy bar slides down with the title (one line, ellipsis) and the share button. Its trigger is an IntersectionObserver sentinel, with no per-frame scroll work.
3. **Composer card:**
   - **Collapsed:** a single 58px row with a pen badge and "מה תרצו להעלות?". Tapping it expands the card in place (height animation) and focuses the topic field.
   - **Expanded:** a title row with close ✕, the topic textarea (auto-grow), the name (the saved-name pill "שולח/ת בשם X · שינוי", or the name input), a full-width 50px "שליחה" button, and the privacy note.
   - After a send: a success banner (the check draws in) and the new card enters at the top of the list. Behaviour matches today: field cleared, name kept, sort set to "new", the "שלך" mark, and the fresh highlight.
   - Closing an empty composer collapses it.
4. **Closed meeting** (`isMeetingOpen` is false): the composer is replaced by a lock card ("הרשימה סגורה לנושאים חדשים" / "אפשר להמשיך לעקוב כאן אחרי הסטטוס"). The vote boxes go read-only and the floating write button is hidden. The mockup's "Closed / past" toggle showed both at once; only the closed state is real.
5. **Sticky toolbar.** One horizontally scrollable row pinned under the compact bar:
   - the sort chip (new ⇄ top, its icon flips);
   - a divider;
   - status filter chips with counts: "הכול N", "חדש N", "בטיפול N", "טופל N";
   - an ⓘ button that opens the status meanings as an **inline panel** under the toolbar, pushing the list down. It uses the `Collapse` primitive, as in the mockup, not a popover. It replaces the legend line.
   - Parents get the filters too; this is new.
   - The row gets a hairline once it's stuck.
6. **List of topic cards.** A two-column grid with the vote box on the inline-start side, which is the thumb side for right-handed Hebrew readers:
   - **Vote box (64px wide, at least 78px tall):** a thumb icon, the count (19px, tabular) and the caption "גם לי חשוב".
     - **Liked** is a filled teal box.
     - **Read-only** applies when the meeting is closed or the topic is "טופל": a sunken grey box with no border, the caption "תמכו", and it isn't announced as a pressable button (`aria-disabled`, with today's aria-labels).
   - **Body:**
     - top row: the status chip, and the share icon on the end side;
     - the topic (16px);
     - the meta line: "שלך" + name · time, with `<bdi>` as today.
   - **Reply**, when there is one: a full-width sunken bubble with a teal inline-start border, "ו" avatar + "ועד ההורים" + "תגובה רשמית" + time, and the text.
   - **Fresh or linked card:** a 2px teal ring plus elevation `ag-2` that fades after about 4s.
7. **Floating "כתיבת נושא" button.** It springs up after about 300px of scroll while the meeting is open. Tapping it scrolls to the top, expands the composer and focuses it.
8. **Loading, error and empty states:**
   - skeleton cards instead of a lone spinner;
   - an icon plus a message for not-found and error;
   - the existing empty and empty-filter copy for empty lists.

### 7.3 Admin view

- **Header:** same as parents, with the eyebrow "🔒 מחובר כמנהל" in gold and no share button (sharing lives in the bottom bar).
- **The same sticky toolbar.** It replaces the four filter tiles and the separate sort toggle. Admin sort defaults to "top", as today.
- **Composer:** the same component, collapsed to "הוספת נושא…".
- **Card:**
  - The vote box is the read-only `admin` stat: count + "הורים", with a rank badge on its corner when sorted by top (`data-testid="rank-badge"`, aria "מקום N"). It keeps the `like-chip` test ID.
  - The body is the topic, then meta + a "תגובה" text button (when there's no reply) + share.
  - Below it, a **full-width status control**: three 44px segments with a sliding thumb tinted per status (sun / teal / navy). It's always above the reply, so opening the reply composer never moves it.
  - Below that, the reply bubble with "עריכה" (and delete with today's confirm), or the reply composer.
- **Status change while a filter is on.** The card **stays in the filtered list**, showing its new status, until the admin changes the filter or the sort. Reasons:
  - a card leaving would slide the next card's status control under the admin's finger (§4);
  - the "טופל" reply nudge would open on a card that just vanished.
  - This changes today's behaviour, where the card disappears at once.
  - Build it with a "kept visible" set of IDs in `useAdminControls`, cleared when the filter or sort changes. Polls and undo don't clear it.
  - The toolbar counts update immediately.
  - It needs a new e2e test.
- **Undo toast:** dark, springs above the bottom bar for 5s with a countdown bar, as "הסטטוס שונה ל״X״ · ביטול" (`data-testid="undo-bar"`).
- **Bottom bar:** blurred white with "שליחת הקישור בוואטסאפ" (primary) and "העתקה" (outline), and safe-area padding.

### 7.4 Reply composer (redesigned)

- It opens inside the card, at full card width, with a height animation. There's no avatar or thread line beside it.
- **The whole box is the field:** one border, one focus ring (teal ring on `:focus-within`), and a borderless textarea inside (`#reply-input`, label "תגובה להורים").
- **Header:** "תגובה לנושא" (or "עריכת התגובה"), the line "👁 גלויה לכל ההורים שיש להם את הקישור" on one row, and ✕ to close.
- **Textarea:** 16px, auto-grows from 3 rows to about 200px.
- **Action row** (end-aligned): the counter (at 60 or fewer left) on the start side, then "ביטול" (or "לא עכשיו" for the nudge), then the primary "פרסום תשובה" with a send icon.
  - An empty send shakes the box and shows "צריך לכתוב תגובה לפני השליחה".
  - Escape cancels.
- **On publish:** the composer collapses and the reply bubble fades in at the same spot.
- **Unchanged:** the nudge after "טופל", one composer at a time, the draft surviving polls, and undo closing an empty nudge.

### 7.5 Motion spec

All of these run under the global `MotionConfig reducedMotion="user"`. CSS keyframes are wrapped in `motion-safe:`.

| What | Trigger | Motion |
|---|---|---|
| Cards reorder or filter | sort or filter change, poll re-sort | `layout` glide, about 460ms `EASE_OUT`; entering cards fade + rise 10px; leaving cards fade (`AnimatePresence`, `popLayout`) |
| New own topic | send | enters from the top (fade, −10px, scale .98), with a ring that fades after about 4s |
| Like | tap | count rolls up or down (old digit out, new in, 260ms); thumb pops (existing `fb-like-pop`); one ring burst; box fill crossfade 220ms |
| Sort chip | tap | icon flips 180°, spring |
| Filter chip / status segment | tap | selected fill crossfade, or the `Segmented` thumb slides (spring), and the label colour crossfades |
| Composer / reply composer / legend | open, close | height + opacity, 360ms `EASE_OUT` |
| Sent banner | send | drops in from −8px; the check path draws |
| Undo toast | status change | springs up from +24px; the countdown bar shrinks linearly over 5s |
| FAB | scroll past about 300px | springs in or out |
| Compact header bar | large header leaves the screen | slides down, 300ms `EASE_OUT` |
| Live dot | always | soft pulse (CSS, `motion-safe` only) |
| Press feedback | buttons, chips, vote box | scale .93–.97 on `:active`, 140ms |

### 7.6 Copy (i18n)

The builder writes the exact Russian copy. Hebrew below.

- **New:**
  - `header.whenToday` "היום";
  - `header.whenTomorrow` "מחר";
  - `header.whenInDays` "בעוד {count} ימים";
  - `header.whenPast` "התקיים";
  - `header.live` "מתעדכן";
  - `list.legendAria` "מה המצבים אומרים";
  - `like.readonlyCaption` "תמכו";
  - `like.parentsCaption` "הורים";
  - `form.newTopicTitle` "נושא חדש לשיחה" (admin: reuse `form.addTopicRow`);
  - `form.close` "סגירה";
  - `reply.composerTitle` "תגובה לנושא";
  - `reply.editTitle` "עריכת התגובה";
  - `reply.official` "תגובה רשמית".
- **Changed values:**
  - `reply.send` becomes "פרסום תשובה" (now a visible label as well as the name);
  - `reply.publicNote` becomes "גלויה לכל ההורים שיש להם את הקישור";
  - `reply.replyButton` becomes "תגובה".
- **No longer rendered:**
  - `list.title`: the count moves into the "הכול" chip;
  - `list.likeHint`: the vote-box caption explains itself;
  - `reply.marker`, `reply.adminBadge`: replaced by `reply.official`.
- Every new key is also added to `AGENDA_KEYS` in `tests/unit/meetings/i18n-keys.spec.ts`, which requires an exact match.
- Keys no longer rendered stay in both files and in that list for now; removing them is a follow-up.

### 7.7 Testing

- **Update the 4 agenda specs to the new markup.** Keep every test ID listed in §5. Changes:
  - the "השב" button name becomes "תגובה";
  - the fresh check moves from `border-top-width` to `data-fresh="true"`;
  - the hint assertion is removed;
  - the filter group stays named "סינון לפי סטטוס" (now chips).
- **New e2e cases** (stubbed, 390×844):
  - parent filter chips filter the list and show counts;
  - ⓘ opens the meanings;
  - an admin status change under a filter keeps the card in place until the filter changes;
  - an open meeting with a past date still shows the composer and no date chip;
  - on a closed meeting the vote boxes are `aria-disabled` and read "תמכו";
  - the compact bar appears after scrolling;
  - the reply textarea is at least 90% of the card's inner width;
  - Russian (LTR) renders with the vote box on the left and the status thumb under the selected segment;
  - with `emulateMedia({ reducedMotion: 'reduce' })` the flows still pass.
- **New unit tests:** the relative-date function (today, tomorrow, N days, past, more than 14 days, Israel time zone around midnight) and the no-raw-hex guard.
- **Visual check before handoff:** screenshots at 390×844 in he and ru (parent, admin, closed, reply composer) compared against the mockup, plus `npm run type-check` and `npm run lint`.

### 7.8 Docs

- Update `docs/features/meetings/README.md` (UI section, tokens, motion).
- This spec lives in `docs/superpowers/specs/`. It is not committed until the user says so (their rule: commit only when asked).

## 8. Decided with the user

- Approach: **rework the layout** (vs a new skin only).
- The mockup `redesign-v1.html` was approved ("good").
- "טופל" stays **navy** and the header stays **navy**: the user didn't switch either "Try" toggle, so the mockup's defaults stand.

## 9. Calls made by Claude (correct any)

1. The vote box sits on the **inline-start** side (right in Hebrew), the thumb side.
2. Parents get the **status filter chips** too, not only the admin.
3. The status legend becomes an **ⓘ inline panel** under the toolbar, as in the mockup.
4. **Sort is a chip** (two states), not a segmented control, so sort and filters fit in one sticky row.
5. A **relative date chip** for upcoming dates only (today to 14 days). There's no "התקיים", and the date never locks the page; open and closed stay the server's rule.
6. Chips are 38px tall visually, with a hit area of at least 44px.
7. The **status control stays one tap** (3 segments) on every admin card, always above the reply.
8. The **reply composer stays inline** in the card rather than a bottom sheet, because iOS Safari and keyboard handling in sheets is fragile.
9. Read-only vote boxes say **"תמכו"**, and the admin stat says **"הורים"**.
10. **Skeleton loading** replaces the spinner.
11. Tokens are **namespaced to this page** (`ag`) and not pushed app-wide.
12. **No new dependencies**: framer-motion is already loaded.
13. Unused i18n keys are kept for now.
14. **Admin status change under a filter:** the card stays put until the filter or sort changes. Today it vanishes at once; that would slide another card's status control under the finger and hide the "טופל" nudge.
15. **Build in the main working tree** on local `main` (`b0c1439`), so your running `localhost:4500` shows it. No commits until you ask. Another session's uncommitted edits to `he.json`, `ru.json` and `FeedbackPanel.tsx` are left alone.

## 10. Left to the builder

- The component split and file names under `agenda/ui/`.
- Tailwind `extend` vs CSS custom properties for the tokens, as long as components use token names, not hex.
- The exact Russian copy.
- The skeleton's look.
- The chip hit-area technique.
- Whether to use `LazyMotion` for this page.
- Spring constants within the stated feel.
