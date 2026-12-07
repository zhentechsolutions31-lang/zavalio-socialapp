# Decisions & Known Limitations

Living log of product/engineering decisions and v1 limitations.

## Auth

- **Logout everywhere — not implemented (v1).** Sessions are stateless JWTs
  (`next-auth` credentials provider, 30-day max age). There is no
  `sessionVersion`/denylist, so changing a password or signing out does not
  invalidate JWTs already issued on other devices. Accepted for v1; a future
  iteration can add a per-user `sessionVersion` column that is compared in the
  `jwt` callback and bumped on password change / "log out everywhere".
- **Deactivated accounts.** Deactivation sets `User.isDeactivated` and blocks
  sign-in with a dedicated error code (`account_deactivated`). The flag also
  hides the account from feeds, search, suggestions, and presence. JWTs issued
  before deactivation remain valid until they expire — the client calls
  `signOut()` immediately after deactivating.

## Notifications

- **Mute message notifications** is stored on `User.muteAllNotifications` and
  enforced at notification-creation time (REST `notify()` and the socket
  server's `createMessageNotifications`). Messages are still delivered in real
  time; only the `NEW_MESSAGE` alert is suppressed.

## Rate limiting

- A lightweight in-memory fixed-window limiter (`src/lib/rate-limit.ts`) guards
  content creation (posts and comments: 30/min/user) and signup (10/min/IP).
  It is **single-instance only**; a shared Redis-backed store is required if
  the app is scaled horizontally.

## Uploads

- **Upload provider is Cloudinary, not UploadThing.** All uploads (posts,
  stories, chat, avatars/covers) use signed direct uploads to Cloudinary
  (`POST /api/uploads/sign` + `src/lib/upload.ts` `uploadToCloudinary`); the
  API validates that avatar/cover URLs are hosted on `res.cloudinary.com`.
  There are zero UploadThing references in code. `.env.example` documents
  Cloudinary (`CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` /
  `CLOUDINARY_API_SECRET`) as the only upload provider. (docs/03, docs/05,
  docs/09 and the phase task files still mention UploadThing as an
  alternative — those are pre-build docs and were not rewritten.)

## Notifications

- **`NEW_MESSAGE` notification type** was added via migration
  `20261129000000_add_new_message_notification` (extends the `Notification`
  `type` enum, adds nullable `conversationId` / `messageId` columns and a
  `(recipientId, conversationId, createdAt)` index). Schema and docs/04
  updated in the same change.

## Theming

- **Dark mode is kept.** docs/08 specifies light + dark themes, so dark mode
  stays even though the Antigravity pack says light-only for v1. The dark
  primary is a lighter teal `#38a9b8` (light primary is the brand teal).

## Stories

- **Story ring uses the brand gradient** per the design pack, not the
  violet→fuchsia gradient written in docs/08 — the two sources conflict and
  the design pack wins for the ring.

## Deployment

- Deployment steps (PM2/Docker, Nginx/Caddy + WSS, coturn/TURN, production DB
  and secrets, Lighthouse on live URLs, `HANDOVER.md`) are tracked in
  `tasks/PHASE-7-POLISH-DEPLOY.md` and require live infrastructure.
