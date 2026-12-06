# PHASE 4 — Real-Time Chat (Socket.IO)

**Goal:** WhatsApp-quality messaging — 1-to-1 and group chats, media, voice notes, typing, presence, ticks, reactions, edit/delete — exactly per the behavior system.

**Read first:** `docs/06-SOCKET-EVENTS.md` (all of it), `docs/08-UI-UX.md §5` (all of it), `docs/05-API-SPEC.md` (Conversations section).

## Tasks

### REST API

- [ ] `GET /api/conversations` chat list (last message, unread count, flags), `POST /api/conversations` (get-or-create 1-to-1 with block + whoCanMessage checks), `POST /api/conversations/group`
- [ ] Conversation management endpoints: details, PATCH (group name/photo; my mute/pin/archive), add/remove members, promote/demote, leave, delete-for-me (clearedAt)
- [ ] `GET /api/conversations/[id]/messages` (cursor history respecting clearedAt + DeletedMessage), in-chat search endpoint, `POST /api/conversations/[id]/read`

### Socket server

- [ ] On connect: join `user:{id}` + all my conversation rooms; presence map + `presence:update` broadcasts; update `lastSeenAt` on final disconnect
- [ ] Handlers: `message:send` (validate membership/blocks, persist with clientTempId, ack, broadcast, `chatlist:update`, notify offline members), `message:edit`, `message:delete` (me/everyone), `message:react`, `message:forward`, `typing:start/stop` (3s auto-expire), `chat:open/close`, `message:read` (+ `message:seen` broadcast), `message:ack-delivered` → `message:delivered`, `presence:query`, `conversation:join`
- [ ] Rate limit: 10 messages / 5s / user → error ack `RATE_LIMITED`
- [ ] Message notifications: when a member is not currently viewing the chat (no `chat:open` socket) and not muted → create Notification row (type: use a generic message notification — add via Notification with type MENTION? No: create with the message preview in `message` field and type… use `STORY_REPLY`-style generic is wrong. Add enum value `NEW_MESSAGE` via a new migration) + emit `notification:new` + `notification:count` to their personal room. (If adding the enum value, update `docs/04` schema copy in both projects and note it in DECISIONS.md.)

### Client

- [ ] `useSocket` production version: connect after login with token, reconnect handling per `docs/06`, global listeners for `notification:new`, `chatlist:update`, presence
- [ ] Zustand `useChatStore`: conversations cache, messages per conversation, typing map, presence map, openChatId
- [ ] Chat list page (`/messages`): rows per `docs/08 §5.6` (online dot, preview with ticks for my last message, unread badge, muted/pinned states), search filter, long-press/hover actions (pin/mute/archive/delete), "New chat" button → user search → starts chat; "New group" flow (pick members → name/photo → create)
- [ ] Chat window (`/messages/[id]`): header (avatar, name, presence/typing status line, audio/video call buttons — wired in Phase 5, render disabled-for-now), message list per `docs/08 §5.1–5.4` (grouping, separators, unread divider, scroll management, load-older without jump, jump-to-bottom button), composer per §5.3 (auto-grow, emoji picker, attach menu: image/video/file via UploadThing `chatMediaUploader`, voice recorder with hold-to-record + slide-cancel using MediaRecorder → `audio/webm`)
- [ ] Message sending pipeline exactly per `docs/06` send flow: optimistic bubble → ack reconcile → delivered/seen tick updates; failure state + retry; offline queue in localStorage flushed on reconnect
- [ ] Message actions: reply (swipe on mobile, hover on desktop) with quote rendering + tap-to-scroll-to-original; reactions (picker + pill + who-reacted sheet); edit (15-min window, "edited" label); delete for me / everyone (tombstone); copy; forward (chat picker); info sheet (seen-by/delivered-to)
- [ ] Auto mark-read while chat open (debounced), typing emit on keystrokes (throttled, stop on send/blur)
- [ ] Group info page/panel: photo/name edit (admin), members list with roles, add members, remove/promote/demote (admin), leave group; system messages for membership changes (socket server writes SYSTEM messages)
- [ ] Share a post into chat: post card ⋯ → "Send in chat" → chat picker → POST_SHARE message rendering the post thumbnail + caption (tap → post detail)

## Acceptance Criteria

- [ ] Two accounts exchange text messages in real time (< 1s) in both directions; ticks progress sent → delivered → seen correctly
- [ ] Typing indicator and online/last-seen update live; last-seen hides when privacy is off
- [ ] Image, video, file, and voice-note messages send and render correctly on mobile + desktop
- [ ] Reply, reaction, edit, delete-for-everyone (tombstone), forward all work live on the other side without refresh
- [ ] Group chat: 3 members chat, admin adds/removes a member, system messages appear, group typing shows names
- [ ] Unread badges on chat list + nav clear when the chat is opened; muted chat accumulates a grey badge only
- [ ] Kill the socket server mid-chat → banner shows reconnecting; compose a message offline → it sends automatically when the server returns
- [ ] History loads older messages on scroll-up with no scroll jump; unread divider appears at the right place on reopen
- [ ] A blocked user cannot message me (send fails with BLOCKED); a FOLLOWERS-privacy user can't be messaged by non-followers
- [ ] `npm run build` passes in both projects
