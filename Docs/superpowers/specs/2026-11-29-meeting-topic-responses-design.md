# Meeting topics: public admin reply per topic, social-network style (short design)

**Date:** 2026-11-29
**Status:** Approved by the user on 2026-11-29 (social reply style; build with parallel Sonnet agents, Opus reviews)
**Builds on:** `2026-11-29-meeting-topics-mobile-design.md` (live since 201068f / 30f8f72 / f05e5f1)
**Mock:** canvas artboard `OnePageFeedback` (social reply style), https://claude.ai/artifact/YbegwGK27ywcx7pC9ftz7W#artboard-OnePageFeedback

## Intent

The flow is: the head creates a meeting → parents add topics → the head sets each topic's status **and writes a public reply** that everyone with the link reads under the topic.

> User's words: "i create meeting ---> parents add idea ---> i may update status + give feedback, must be designed", "i must be able to reply public", "need be marked as 'reply' like social network style".

## Goals

- **Reply look (everyone):** the reply sits under the topic like a social-network comment reply.
  - It is indented and joined to the topic by a thin thread line.
  - Next to it is a small round "ו" avatar.
  - The text sits in a grey comment bubble whose author line is **ועד ההורים** plus an "מנהל" (admin) badge.
  - Below the bubble, a small grey line reads "השיב/ה · ‹date›".
  - No reply means nothing extra.
- **Admin** (logged in, on the same public link):
  - A **השב** (Reply) text button with a reply-arrow icon sits on the card's meta row, shown only when there's no reply yet.
  - It opens a reply composer in the same thread position: the avatar, a rounded 17px input (500 max) with placeholder "כתבו תגובה להורים…", and a round send button.
  - Below the composer: the note "התגובה גלויה לכל מי שיש לו את הקישור" and a **ביטול** button.
  - Under a published reply, small **עריכה · מחיקה** links. Edit reopens the composer prefilled; delete asks inline, "למחוק את התגובה?".
- **Toasts:** "התגובה פורסמה" on save and "התגובה נמחקה" on delete.
- **Optional nudge:** tapping **טופל** on a topic with no reply opens the composer with the placeholder "כתבו להורים מה הוחלט…". It's never required.
- **Visibility:** the reply also shows on the admin meeting page (read-only) and in the PDF export.

## Non-goals

- Threads or conversations.
- Parents replying.
- Several replies per topic.
- Notifications.
- Rich text or attachments.

## Anti-goals

- A reply that only the admin can see (the user wants it **public**).
- Losing a draft reply when the 15s poll refreshes the list.

## Design

- **Data** (additive migration, applied like the last one: snapshot → Management API → post-check):
  - `meeting_ideas.response_text TEXT NULL`, plus `CHECK (char_length(response_text) <= 500)`.
  - `meeting_ideas.responded_at TIMESTAMPTZ NULL`.
  - RLS stays as it is (service role only); no new policies.
- **API:** extend the existing admin-only `PATCH /api/meetings/[id]/ideas/[ideaId]` to accept `{ discussion_status?, response_text? }`, with at least one field.
  - `response_text` is trimmed and must be 1–500 characters. Saving it sets `responded_at = now()`.
  - `null` or `""` clears both fields.
  - The response returns the updated idea.
  - `GET` already returns `*`, so the new fields come through automatically.
- **Type:** `MeetingIdea` gains `response_text?: string | null` and `responded_at?: string | null`.
- **Client:**
  - The draft text lives in the card's local state, so polling never overwrites an open editor.
  - Saving: show "שומר…", then on success replace the idea locally with the server's version and show the toast "העדכון נשמר". On failure, keep the editor open with the text, and show the toast "לא הצלחנו לשמור את העדכון".
  - Deleting: ask "למחוק את העדכון?" inline (no browser `confirm()`).
- **i18n:** all new copy goes in `messages/he.json` and `ru.json` under `meetingAgenda.reply.*`.
- **Mobile:**
  - The textarea uses 17px text, has max length 500, and shows a counter at ≤60 characters left.
  - Buttons are at least 44px.
  - The reply box wraps long text (`overflow-wrap:anywhere`) and isolates the text direction with `<bdi>`.

## Approaches

1. **Two columns on `meeting_ideas` plus an extended PATCH (picked).** Smallest change, one reply per topic, reuses the existing admin-only route and polling.
2. A separate `meeting_idea_responses` table (history, several replies). More than was asked; parked unless threads are wanted later.
3. Reusing `description` for replies. It's already the parent's own field, so mixing them would be confusing. Rejected.

## Testing

- **Unit:** the response schema (trim, 1–500, null clears).
- **E2E** (stubbed, 390×844):
  - a parent sees the reply box, and doesn't see it when there's no reply;
  - admin add → PATCH body → box shows;
  - edit and delete;
  - the "טופל" nudge opens the editor;
  - a draft survives a poll;
  - a failed save keeps the text;
  - Russian copy.
- **Gated production API test** (existing spec, extended):
  - an admin PATCH with `response_text` sets `responded_at`;
  - `null` clears it;
  - a non-admin PATCH gets 401;
  - 501 characters gets 400.

## Build

**Fresh Sonnet agents** implement this (user request), one task at a time, each with a task review. Then a final review, the migration (with backup) before the push, then push.

## Calls made by Claude (correct any)

- The author shown is **ועד ההורים** with an "מנהל" (admin) badge, not your personal name, so it reads as the committee's reply.
- One reply per topic, 500 characters.
- The reply is public to everyone with the link.
- The reply is optional; the nudge appears only on "טופל".
- Editing happens on the public page while logged in. The admin meeting page shows replies read-only.
