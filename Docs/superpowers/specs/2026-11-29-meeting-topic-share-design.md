# Share a single meeting topic — design

Approved 2026-11-29.

## Intent
Every topic on `/[locale]/meetings/[id]` can be sent to someone on its own. Today both share buttons send only the meeting URL.

## Goals
- A share icon on every topic card, in the parent and admin views.
- The recipient lands on that topic, scrolled into view and highlighted.

## Non-goals
- No per-topic page, no per-topic link preview (OG metadata).
- No database or API change.
- The old `/admin/meetings/[id]` page does not change.

## Approaches
| Approach | Recipient gets | Trade-off |
|---|---|---|
| **A. Link to the topic (chosen)** | Meeting page, scrolled to the topic and highlighted | Small, no database change |
| B. Text and meeting link | Top of the list | Smallest, topic is hard to find |
| C. Page per topic | Only that topic, own preview title | New page and metadata, hides other topics |

## Decisions
- Tapping the icon opens WhatsApp (`wa.me`) with the topic title and the link, like the existing share buttons.
- Link: the meeting URL for the current locale plus `?topic=<ideaId>`. Any other query or hash is dropped.
- Shown on closed meetings and on handled (`decided`) topics too.
- Missing, malformed or unknown `topic` value: the normal list opens, no error.

## Left to the builder
- Icon placement in each card (parent: next to the like button; touch target at least 44px, with a translated `aria-label` in `he` and `ru`).
- Scroll once, after the list first loads; the 15-second refresh must not scroll again.
- The meeting-level share buttons must keep sending the plain meeting URL, even when the page was opened from a topic link.

## Constraint
Build after the public admin replies work (`2026-11-29-meeting-topic-responses-design.md`) is committed: both change `TopicCard.tsx`, `messages/he.json` and `messages/ru.json`.
