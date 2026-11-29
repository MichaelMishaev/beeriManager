# Bugs found + fixed

## 2026-11-30 — Phone Back closed the app from the calendar; many pages had no back button (gh#2)
- **How found:** user report on a phone.
- **Root cause:** (1) the home page's open calendar had no history entry, so Back on the first page left the app; (2) Chromium marks history entries added before the first tap as skippable for the Back button, so `BackToHomeGuard`'s home entry was ignored on a page opened directly. Tests used `history.back()`, which is not affected. (3) Parent pages relied on the small logo to get home.
- **Fix:** `useBackToClose` for the calendar and holidays dialog; a `CloseWatcher` in the guard until the first tap (touch screens); a back button in the top bar on every page below the home page; the three pages that had their own back button now use that one.
- **Not verified:** a real Android phone's Back button, and iOS.
- **Files:** `src/hooks/useBackToClose.ts`, `src/hooks/useGoBack.ts`, `src/components/layout/BackToHomeGuard.tsx`, `src/components/layout/Navigation.tsx`, `src/components/features/homepage/PublicHomepage.tsx`, `tests/e2e/navigation/`.

## 2026-11-29 — Meeting time saved in the wrong time zone
- **How found:** while adding the date to the meeting page header; the stored value was `2026-12-04T19:56:00+00:00`.
- **Root cause:** the new-meeting form sent the `datetime-local` value (no time zone) as is, and the `timestamptz` column read it as UTC. A typed time showed 2 hours late in Israel (3 in summer).
- **Fix:** the form converts it with `localInputToIso` before sending; the meeting page header takes the day in `Asia/Jerusalem` (`meetingDay`).
- **Not fixed:** meetings created before this change still hold the shifted time.
- **Files:** `src/lib/meetings/date.ts`, `src/app/[locale]/(admin)/admin/meetings/new/page.tsx`, `src/components/features/meetings/agenda/MeetingDate.tsx`, `tests/unit/meetings/date.spec.ts`.

## 2026-11-29 — Meeting topics: Hebrew names scrambled the Russian byline

- **How found:** read-only phone screenshots of the live `/ru/meetings/[id]` page after the release.
- **Root cause:** the card byline was one string, `"<name> · <date>"`. In the Russian (LTR) page a Hebrew name and the Russian date ran through the browser's bidi algorithm together, so the line rendered as `7 • מי ! תנחשו янв.`. The admin meeting page had the same risk inside the translated `submittedBy` sentence.
- **Fix:** `src/components/features/meetings/agenda/TopicCard.tsx` renders the name and the date as separate `<bdi>` elements; `src/app/[locale]/(admin)/admin/meetings/[id]/page.tsx` wraps the name in U+2068/U+2069 isolates. Test: `byline isolates the name and the date so mixed scripts do not scramble` in `tests/e2e/meetings/agenda-parent.spec.ts`.

## 2026-11-29 — Likes on two topics in a row could mint two voter keys
- **How found:** final whole-branch review on 2026-11-29, before release.
- **Root cause:** per-idea serialisation let two cookie-less like requests run at once. Like `PUT`s were queued per topic, not per device. A new parent (no `beeri_voter` cookie yet) who liked topic A and then topic B before A answered sent two requests without a cookie; the server issued a different voter key to each and the browser kept only the last cookie. The other like stayed counted but showed as not liked after the next poll, could be given a second time, and the per-IP new-voter budget was charged twice.
- **Fix:** a device-wide like chain. Every like request of the page goes through one promise queue (`likeQueue` in `src/components/features/meetings/agenda/useAgenda.ts`), so at most one is in flight; the state to send is read when the request's turn comes. The per-topic debounce, optimistic UI and rollback are unchanged.
- **Verified:** stubbed e2e `likes on two topics are sent one at a time` in `tests/e2e/meetings/agenda-parent.spec.ts` (failed before the fix, passes after). **Not verified:** against the real API (local env uses the production database).
- **Still open:** the queue is per open page, so two tabs opened at once on a brand-new device can still race.
- **Files:** `src/components/features/meetings/agenda/useAgenda.ts`.

## 2026-11-29 — Like limits for meeting topics could be bypassed
- **How found:** automated security review of commits `620955a` and `5edb9c6`, during development, before release. The like endpoint was never deployed and the `meeting_idea_likes` migration is not applied.
- **Root cause:** voter keys were client-rotatable or forgeable, so they bypassed the like limits. `PUT /api/meetings/[id]/ideas/[ideaId]/like` limited by the `beeri_voter` cookie only: a request without the cookie got a fresh key every time, and any random UUID v4 sent as the cookie was accepted as a known device. Either way a script was never rate limited and could add one like per request. The limiter's cleanup also ran a full scan on every hit once it held more than 5000 keys.
- **Fix:** per-IP limits, a bounded limiter, and HMAC-signed voter cookies.
  - Per IP: 120 like requests per minute, and 50 new voter keys per 10 minutes (`likeIpRateLimiter`, `newVoterIpLimiter`, `clientIp` in `src/lib/meetings/rate-limit.ts`).
  - Limiter: the cleanup scan runs at most once per window, and a hard cap (`maxKeys`, default 10,000) evicts the oldest keys.
  - Cookie: the value is `<uuid>.<HMAC-SHA256 signature>`, signed with `JWT_SECRET` (`signVoterKey`, `readVoterKey`, `voterSecret` in `src/lib/meetings/voter.ts`). An unsigned or wrongly signed cookie counts as a new device.
- **Verified:** `tests/unit/meetings/rate-limit.spec.ts` and `tests/unit/meetings/voter.spec.ts` pass; `npm run type-check` and `npm run lint` pass. **Not verified:** neither route was called (local env uses the production database); the wiring of the limits in the route is covered only by reading the code until the planned endpoint check.
- **Still open:** one address can still get 50 new voter keys per 10 minutes, so 50 extra likes per topic. Limits are per server instance. *(Update: the new-voter cap was raised to 200 per 10 minutes in 201068f, so the bound is now 200.)*
- **Files:** `src/lib/meetings/rate-limit.ts`, `src/lib/meetings/voter.ts`, `src/app/api/meetings/[id]/ideas/[ideaId]/like/route.ts`, `src/app/api/meetings/[id]/ideas/route.ts`.

## 2026-11-29 — Meeting topics could be submitted without a name
- **How found:** spec review on 2026-11-29 (meeting topics and likes): the topic form requires a name, but the API did not.
- **Root cause:** `POST /api/meetings/[id]/ideas` treated `submitter_name` as optional and stored `null` instead of the name whenever `is_anonymous` was true, which was also the default when the field was missing.
- **Fix:** the route validates with the shared zod schema `topicSubmissionSchema` (`src/lib/meetings/agenda.ts`), which requires a trimmed name of 1–100 characters; the name is always stored and `is_anonymous` is always `false`. Errors now carry a `code` (`validation` / `not_found` / `meeting_closed` / `server`).
- **Verified:** `npm run type-check` and `npm run lint` pass; the schema is covered by `tests/unit/meetings/agenda.spec.ts`. **Not verified:** the route itself was not called (local env uses the production database); that check is planned for a later task.
- **Files:** `src/app/api/meetings/[id]/ideas/route.ts`.

## 2026-11-25 — AI assistant route answered without login
- **How found:** review during the admin redesign: `POST /api/ai-assistant` had no auth check, so anyone with the URL could spend the OpenAI budget.
- **Fix:** the route requires the admin `auth-token` (401 otherwise). `src/app/api/ai-assistant/route.ts`. The daily usage limit was then removed completely at the owner's request (route, chat counter, `/api/ai-assistant/check-limit`); the 5000-character message limit stays.
- **Verified:** without cookie → 401; logged-in admin → 200 (greeting action, no OpenAI call).

## 2026-11-25 — Delete-everything API routes removed
- **How found:** live browser test agent read the routes: `DELETE /api/events` and `DELETE /api/highlights` (no ID) deleted every row. Admin-only, but nothing in the app or tests called them.
- **Fix:** both handlers removed; deleting a single item by ID is unchanged. Verified: both now return 405.

## 2026-11-25 — Small admin text and layout fixes
- Admin banner and AI button label were hard-coded (Hebrew / English on Russian pages) → `admin.common.adminModeBanner|aiAssistant|aiAssistantOpen`.
- Protocol draft banner wrapped one word per line and scrolled the page sideways at 375px → stacks vertically on phones (`src/components/ui/draft-banner.tsx`; its text is still Hebrew only).
- Event delete confirm said "cannot be undone" although the event is archived → reworded.
- Protocol edit page always redirected to `/he/...` and to a nonexistent `/admin/protocols` → uses the current locale.

## 2026-11-25 — Editing a ticket did nothing (no request, no error)
- **How found:** live browser test of the admin: pressing "עדכן כרטיס" on `/admin/tickets/[id]/edit` sent no request.
- **Root cause:** `TicketForm` spread the database row into the form defaults. Empty columns arrive as `null`, but the Zod schema accepts only a string or `undefined`, so validation failed on fields that have no input (`venue`, `team_home`, …) and the error had nowhere to show. Older than the admin redesign.
- **Fix:** defaults are mapped field by field, `null` → `undefined` / `''`. `src/components/features/tickets/TicketForm.tsx`.
- **Verified:** on 3 real tickets with null columns the form now submits a PUT (request intercepted in the browser, nothing written). A real save was not performed.

## 2026-11-25 — Admin home counts disagreed with the lists (survey 18 vs 7, feedback 62 new vs 50 total)
- **How found:** live browser test of the admin hub and parents inbox.
- **Root cause:** the survey count in `/api/dashboard/admin-counts` counted soft-deleted rows and ignored the school filter that the list uses; the feedback list was capped at 50 rows while the count was not.
- **Fix:** the survey count uses the list's filters (`school_id`, `deleted_at is null`); the feedback panel loads up to 1000 rows (API cap raised from 100 to 1000, admin-only route).
- **Verified:** counts API survey 7 = list 7; feedback list 63 rows, 62 new = hub 62.
- **Files:** `src/app/api/dashboard/admin-counts/route.ts`, `src/app/api/feedback/route.ts`, `src/components/features/admin/inbox/FeedbackPanel.tsx`.

## 2026-11-25 — Admin events list silently stopped at 100 events
- **How found:** live browser test: the "past" count dropped by one when a draft was added.
- **Root cause:** `/api/events` caps every request at 100 rows, newest first, so the oldest past events fell off.
- **Fix:** a logged-in admin may load up to 1000; the public cap stays 100. The admin list asks for 1000.
- **Verified:** admin request returns 217 events, the same request without login returns 100.
- **Files:** `src/app/api/events/route.ts`, `src/app/[locale]/(admin)/admin/events/page.tsx`.

## 2026-11-25 — Russian tab labels were cut off in the admin
- **How found:** live browser test at 375px ("Предстоящи…").
- **Root cause:** `AdminSegmentedTabs` used `truncate` on each tab.
- **Fix:** labels wrap onto a second line instead. `src/components/features/admin/AdminSegmentedTabs.tsx`. Verified by screenshot in ru and he.

## 2026-11-24 — Admin redesign: four bugs found in the 375px browser sweep (he and ru)
Found by opening every admin route in `he` and `ru` at 375px during the redesign build.

### Async server pages under `(admin)` 404'd without `setRequestLocale`
- **Root cause:** async server pages that call `getTranslations()` need the request locale set; without `setRequestLocale(params.locale)` next-intl could not resolve it and the route 404'd in the build.
- **Fix:** call `setRequestLocale(params.locale)` first (or pass the locale to `getTranslations`). Files: `committees/page.tsx`, `vendors/page.tsx`, `vendors/[id]/page.tsx`, `tags/page.tsx` under `src/app/[locale]/(admin)/admin/`.

### Lucide icon components passed as props from server pages crashed the page
- **Root cause:** icon components are functions and cannot cross the server-to-client boundary as props.
- **Fix:** icons are rendered in the server page or mapped by key inside the client component. Same four files.

### Long unbroken URLs in urgent messages caused horizontal scroll at 375px
- **Root cause:** a message containing a long URL had no break opportunity, so the card grew wider than the viewport.
- **Fix:** `[overflow-wrap:anywhere]` on the message container in `urgent/page.tsx`. Checked by `tests/e2e/admin/frame.spec.ts` (no horizontal scroll, he and ru).

### Midnight-UTC imported events showed "02:00" instead of all-day in the admin events list
- **Root cause:** calendar imports store all-day events as midnight UTC with no end time; formatted in Asia/Jerusalem that is 02:00 (03:00 in summer), so the list showed a clock time.
- **Fix:** `events/page.tsx` treats a start at 00:00 UTC with no end time as all-day. Covered by `tests/e2e/admin/events-list.spec.ts`.

## 2026-10-25 — BackToHomeGuard rewrote the address bar to /he; refresh on any deep page loaded the home page
- **How found:** user reported that opening `https://beeri.online/he/kiss-and-ride` directly and pressing Back on an iPhone still left the app. An earlier "Back lands on /he" check was a false positive (the URL was already `/he` before Back). Tracing the History API calls on the live site showed the real sequence: `replaceState(/he/kiss-and-ride)` (Next) → `replaceState(/he)` (guard) → `pushState(…/he/kiss-and-ride)` (guard) → `replaceState(/he)` (Next). 12/12 fresh live visits ended with the address bar on `/he` while the deep page was on screen; reloading showed the home page. Locally it also intermittently rendered the home page content instead of the deep page (≈3 in 8 runs).
- **Root cause:** in Next 14.2 the App Router patches `window.history.pushState/replaceState` on the instance (`app-router.js`): plain state objects get Next's internals copied in (`__NA`) and every URL change is synced into the router's `canonicalUrl`. The guard's `replaceState({}, '', '/he')` therefore (a) did not create the plain `{}` entry its comment assumed, and (b) told the router the page was `/he`, so Next's own history updater overwrote the address bar back to `/he` after the guard's `pushState`.
- **Fix:** call the native `History.prototype.replaceState/pushState` (via `.call(window.history, …)`) so Next's patch never sees the guard's two history edits. Result: the URL stays on the deep page, a refresh stays there, Back ends on the home page.
- **Verified:** traced locally before/after; new `tests/e2e/navigation/back-to-home-guard.spec.ts` fails 6/7 on the original guard and passes 7/7 with the fix (Chromium). Direct link → Back reaches `/he` in Chromium, WebKit and Firefox under automation. **Not verified:** a real iPhone's Back button (Safari/Chrome on iOS skip history entries added by script without user interaction; automation does not exercise that UI path), and reload → Back in automated WebKit (the page crashes in Playwright's WebKit there, also on a path where the guard is not involved).
- **Files:** `src/components/layout/BackToHomeGuard.tsx`, `tests/e2e/navigation/back-to-home-guard.spec.ts`. Introduced by the commit "fix: phone Back button now returns to home instead of leaving the app".

## 2026-10-25 — Phone Back button left the app from deep pages
- **How found:** user report: on non-base screens, Back exits the app instead of returning to the base screen.
- **Root cause:** pages opened directly (WhatsApp link, home-screen shortcut) are the first history entry, so there was no in-app entry under them to go back to. Per-page `router.back()` buttons had the same hole.
- **Fix:** `BackToHomeGuard` (mounted in `[locale]/layout.tsx`) inserts the home entry under a landing page; Back (system and `router.back()` buttons) now ends on home. The inserted entry has plain `{}` state so Next's popstate handler hard-loads it.
- **Files:** `src/components/layout/BackToHomeGuard.tsx`, `src/app/[locale]/layout.tsx`.

## 2026-10-25 — Committee Corner homepage card kept rocking
- **How found:** user pointed at the homepage card inner content (`a > Card > CardContent`) rotating on `/he`.
- **Root cause:** `CommitteeCornerCard` used `animate-float-soft` on the card. Combined with the skewed shine sweep it read as a continuous tilt.
- **Fix:** removed `animate-float-soft` (and the hover pause). Shine sweep on the overlay/badge is unchanged.
- **Files:** `src/components/features/homepage/CommitteeCornerCard.tsx`.

## 2026-10-19 — Russian text rendered in Times New Roman on the gazette pages
- **How found:** an agent building `/ru/class-committee-bylaws` noticed it; confirmed on `/ru/regulations` with CDP `CSS.getPlatformFontsForNode` (Cyrillic glyphs → "Times New Roman", no Noto Serif file ever requested).
- **Root cause:** next/font emits, for each family, a generated `__Family_Fallback` face with `unicode-range: U+0-10FFFF` (local Times New Roman). It sits right after the real family in the `variable` stack and claims every codepoint, so Cyrillic never reached the Noto Serif face placed later in the chain.
- **Fix:** on ru pages put the Cyrillic face first (`.root.cyr` overrides `--serif-head/--serif-body/--label`); `GazetteStamp` now inherits `--label` instead of its own chain.
- **Files:** `regulations-gazette.module.css`, `RegulationsModalContent.tsx`, `GazetteStamp.tsx`, `class-bylaws-gazette.module.css`.

## 2026-10-19 — Page fonts silently fell back to Rubik
- **How found:** screenshots showed sans-serif headings; computed `font-family` was Rubik.
- **Root cause:** the CSS stacks referenced `var(--font-formal)`, which is not defined on the page; an undefined `var()` makes the whole custom property invalid at computed-value time, so the stack was empty and inherited Rubik.
- **Fix:** load every gazette font in the component and reference only `--font-gz-*` variables.

## 2026-10-19 — Dead white space under the site footer
- **How found:** user screenshot of `/he/class-committee-bylaws`.
- **Root cause:** `Footer` always had `pb-24 md:pb-0`, reserving room for the homepage-only `FloatingActionMenu` pill; every other page got ~96px of empty space on mobile.
- **Fix:** apply the padding only on the homepage (`/`, `/he`, `/ru`). `src/components/layout/Footer.tsx`.

## 2026-10-19 — Mobile index jump overshot its target
- **Root cause:** the open index list was in normal flow, so closing it on click shifted the page mid-scroll.
- **Fix:** the open list floats (`position: absolute`) over the page; toggling never changes layout.
