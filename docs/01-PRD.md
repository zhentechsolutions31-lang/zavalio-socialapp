# 01 — Product Requirements Document (PRD)

## 1. Product Summary

A modern social media app (Instagram/Facebook-style core, WhatsApp-style chat) where users sign up in seconds, create a profile, publish posts, follow people, chat in real time, and make audio/video calls — all in one responsive web app.

**Working name:** `SocialApp` (rename freely — search/replace across docs).

## 2. Target Users

- General public, mobile-first (most users on phones, app must behave like a native app on mobile web).
- Users expect: instant signup, fast feed, WhatsApp-quality chat, one-tap calling.

## 3. Authentication Requirements

- **Signup:** full name, username (unique), email (unique), password (min 8 chars). Optional: date of birth, gender.
- **NO email verification. NO OTP. NO phone verification.** Account is active immediately after signup and the user is auto-logged-in.
- **Login:** email *or* username + password.
- Session: NextAuth credentials provider, JWT session strategy, 30-day session.
- Forgot password: since there is no email verification, provide a simple reset via email link **only if** an email service is configured; otherwise this feature is out of scope for v1 (note it in UI as "coming soon" — do not fake it).
- Username rules: 3–30 chars, lowercase letters, numbers, dots, underscores; cannot start/end with a dot; unique, case-insensitive.

## 4. User Stories

### Auth & Profile
- As a visitor, I can sign up in under a minute and land directly in the app.
- As a user, I can edit my profile: avatar, cover photo, name, username, bio (150 chars), website, location, date of birth, gender, privacy (public/private account).
- As a user, I can view any public profile with their posts, followers, following counts.
- As a user with a private account, I approve/deny follow requests.

### Posts & Feed
- As a user, I can create a post with text, up to 10 images, or 1 video; I can tag users and add hashtags and a location.
- As a user, my home feed shows posts from people I follow + my own, newest first.
- As a user, I can like/unlike, comment, reply to comments, like comments, share (repost), save/bookmark, edit, and delete my posts.
- As a user, I can report a post and hide posts from a user.

### Social Graph
- As a user, I can follow/unfollow, see followers/following lists, search users by name/username, get "suggested users", block/unblock and mute users.

### Chat (real-time)
- As a user, I can start a 1-to-1 chat with anyone (respecting blocks/privacy) and create group chats (up to 50 members) with a group name/photo and admins.
- As a user, I can send text, images, videos, files, voice notes, emojis, stickers (emoji packs), GIFs (via URL), and share a post into a chat.
- As a user, I can reply to a message, react with emoji, edit my message (within 15 min), delete for me / delete for everyone, forward a message, pin a message in chat, search inside a chat, and see **typing indicators, online/last-seen, delivered and seen (read) receipts**.
- As a user, my chat list shows last message, time, unread count badge, mute/pin/archive chats.

### Calls
- As a user, I can start an **audio or video call** from a chat or profile; the receiver gets a full-screen incoming call UI with ringtone; accept/decline; during call: mute mic, camera on/off, speaker toggle, switch camera (mobile), end call; missed/declined calls appear in chat as system messages and in a Calls tab with call-back button.

### Notifications
- As a user, I get real-time notifications for: likes, comments, comment likes, follows, follow requests, mentions, tags, messages (when chat not open), calls missed. A notifications page lists them with read/unread state; a badge shows unread count.

### Stories
- As a user, I can post a photo/video story that disappears after 24 hours, see who viewed it, and reply to a story (goes to chat).

## 5. Non-Functional Requirements

- **Performance:** feed first paint < 2s on 4G; message send feels instant (optimistic UI); images lazy-loaded; use Next.js `Image`.
- **Responsive:** breakpoints — mobile <768px (bottom nav bar), tablet 768–1024px, desktop >1024px (left sidebar nav). See `08-UI-UX.md`.
- **Security:** hashed passwords, server-side auth checks on every route, rate limit auth endpoints (10 req/min/IP), validate all input with Zod, Prisma parameterized queries only, upload type/size validation.
- **Reliability:** socket auto-reconnect with backoff; messages sent while offline are queued client-side and sent on reconnect; server stores every message in MySQL (socket is transport, DB is truth).
- **Scalability note (v1):** single Socket.IO server is fine. Design socket code so a Redis adapter can be added later without changing event names.

## 6. Out of Scope (v1)

- Email/phone verification, 2FA
- Payments, ads, marketplace, live streaming, reels editor (short video *posts* are in scope; a separate reels feed is not)
- End-to-end encryption (transport is TLS; messages stored server-side)
- Native mobile apps (the web app must be installable-feeling and fully responsive instead)
- Group video calls (v1 calls are 1-to-1 only; group *chat* is in scope)

## 7. Success Criteria

- A new user can sign up and publish a first post in < 2 minutes.
- Two users can chat in real time with typing/seen indicators, and complete a video call, on mobile and desktop browsers.
- All Phase acceptance criteria (in `/tasks`) pass.
