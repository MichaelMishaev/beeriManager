# Navigation and Back

An installed app has no browser toolbar, so every page below the home page needs its own way back.

## The back button

| Pages | Back button |
|---|---|
| `/he`, `/ru` (home) | none |
| `/admin` (dashboard) | none |
| Other admin pages | `AdminPageHeader` (see `../admin/README.md`) |
| `/meetings/[id]` | its own (that page hides the top bar, see `../meetings/README.md`) |
| `/landing` | in the page's own top bar (the main bar is not rendered there) |
| Everything else | in the main top bar (`components/layout/Navigation.tsx`) |

Do not add a second back button inside a page that has the top bar. Links to a named section
("חזרה לאירועים") are fine.

All of them use `hooks/useGoBack.ts`: go back when the tab has history, otherwise go to the fallback (home).

## The phone's Back button

| Situation | What makes Back work |
|---|---|
| Page opened directly (WhatsApp link, home-screen shortcut) | `BackToHomeGuard` adds a home entry underneath |
| Same, before the first tap, Android Chrome | the guard's `CloseWatcher`. Chrome skips history entries added before a tap, so Back would close the app |
| Home page with the calendar or holidays dialog open | `hooks/useBackToClose.ts` adds an entry; Back closes it |

A new panel or dialog that opens on a page should use `useBackToClose` if Back ought to close it.

## Limits

- Automated browsers cannot press Android's Back button. The tests send Escape, which raises the same close request.
- `CloseWatcher` is not in every browser. Where it is missing, Back before the first tap behaves as before.

## Tests

`tests/e2e/navigation/back-to-home-guard.spec.ts`, `tests/e2e/navigation/page-navigation.spec.ts`.
Both block every non-GET request: local dev uses the production database.
