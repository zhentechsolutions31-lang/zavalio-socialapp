# PHASE 6 — Notifications & Stories

**Goal:** The notifications center goes live (real-time), and Stories (24h) work end to end.

**Read first:** `docs/02-FEATURES.md §G–H`, `docs/05-API-SPEC.md` (Notifications + Stories), `docs/08-UI-UX.md §7`.

## Tasks

### Notifications
- [x] Audit all notification creation points from Phases 2–5 (likes, comments, replies, comment likes, follows, follow requests, mentions, tags, missed calls, new messages) — every one writes a Notification row AND emits live via internal emit / socket server
- [x] `GET /api/notifications` (cursor), `GET /api/notifications/unread-count`, `POST /api/notifications/read-all`, `POST /api/notifications/[id]/read`
- [x] Notifications page: grouped by Today / Yesterday / Earlier; row = actor avatar, text ("@ali liked your post"), relative time, post thumbnail when relevant; tap → navigates to the post/profile/chat; follow-type rows include a Follow Back button; follow-request rows include Accept/Decline
- [x] Real-time: `notification:new` prepends to the open list + increments the nav badge; opening the page marks all read (badge clears)
- [x] Nav badge component shared between notifications count and messages unread count (messages badge comes from chat list data)

### Stories
- [x] API: `POST /api/stories` (UploadThing media, expiresAt = +24h), `GET /api/stories/feed` (grouped by author, own first, unseen before seen), `POST /api/stories/[id]/view`, `GET /api/stories/[id]/viewers`, `DELETE /api/stories/[id]`
- [x] Story tray on home (horizontal avatar row with rings per `docs/08 §7`): my avatar with + (create), then following users with active stories
- [x] Create flow: pick photo/video → preview → optional caption → post; progress state during upload
- [x] `StoryViewer`: full-screen, segmented progress bars (auto-advance 5s for images, video duration for videos), tap zones, hold-to-pause, mute for videos, author header (avatar, name, time), close on swipe-down/X
- [x] Owner view: viewers sheet (list + count); viewer view: reply input → sends the story reply as a chat message (get-or-create conversation, message body = reply text with a story thumbnail reference — implement as TEXT message prefixed by a quoted story card: add `storyReply` JSON into Message.body? Cleaner: reuse replyTo mechanism is wrong; store as TEXT with body text and a `mediaUrl` = story media URL + type POST_SHARE? Use type TEXT and put the story media URL in mediaUrl with type… — simplest acceptable: send a TEXT message "Replied to your story: <text>" plus attach the story media as an IMAGE/VIDEO message right before it. Choose this two-message approach and note it in DECISIONS.md.)
- [x] View marking: opening a story marks it viewed (ring turns zinc); expired stories never appear (API filters expiresAt)
- [x] Muted users' stories are hidden; blocked users' stories never appear

## Acceptance Criteria

- [x] Like/comment/follow/mention actions by user B appear in user A's notifications within ~1s without refresh, with correct navigation targets
- [x] Badge counts match reality and clear on opening the notifications page
- [x] Follow-request notification Accept/Decline works inline
- [x] Post a story → appears in followers' trays with gradient ring; after viewing, ring greys
- [x] Story viewer navigates multiple stories/authors correctly; video stories play with sound toggle
- [x] Owner sees the viewers list update after another account views
- [x] Story reply lands in the author's chat; a story older than 24h (test by back-dating expiresAt in DB) disappears from the tray
- [x] `npm run build` passes in both projects
