# 03 — System Architecture

## 1. High-Level Architecture

```
┌──────────────────────── Browser ────────────────────────┐
│  Next.js App (React, App Router)                        │
│  ├─ Pages (SSR/RSC) + Client components                 │
│  ├─ TanStack Query → REST API                           │
│  ├─ Socket.IO client → chat, presence, notifications    │
│  └─ WebRTC peer connection → audio/video (P2P media)    │
└───────┬──────────────┬──────────────┬───────────────────┘
        │ HTTPS        │ WSS          │ (signaling via WSS)
┌───────▼───────┐ ┌────▼─────────────┐        ┌───────────┐
│ Next.js server│ │ Socket.IO server │◄──────►│  MySQL 8  │
│ (API routes)  │ │ (custom Node srv)│ Prisma │ (Prisma)  │
└───────┬───────┘ └────┬─────────────┘        └───────────┘
        │              │
        ▼              ▼
  UploadThing/     STUN (Google) + TURN (coturn / Twilio)
  Cloudinary       for WebRTC NAT traversal
  (media storage)
```

**Key decision:** Next.js API routes cannot host Socket.IO directly. Run **one custom Node server** that serves BOTH Next.js and Socket.IO on the same port in development and production (self-hosted), OR run the socket server as a separate small Node app (`socket-server/`) sharing the same database and JWT secret. This doc uses the **separate socket server** approach — cleaner for deployment (Next.js on Vercel is NOT possible with a custom server; self-host both, or Next.js on Vercel + socket server on Railway/Render/VPS — see `10-DEPLOYMENT.md`).

**Shared contract between the two servers:**
- Same `NEXTAUTH_SECRET` — the socket server verifies the NextAuth JWT (or a short-lived socket token issued by `GET /api/socket-token`) before accepting a connection.
- Same Prisma schema / MySQL database. The socket server writes messages, receipts, call logs; the REST API reads them.
- Socket server never trusts client-sent userIds: identity comes only from the verified token.

## 2. Folder Structure

```
social-app/
├─ docs/                        ← this documentation (do not modify while building)
├─ prisma/
│  └─ schema.prisma             ← from 04-DATABASE-SCHEMA.md
├─ public/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login/page.tsx, signup/page.tsx
│  │  ├─ (main)/
│  │  │  ├─ layout.tsx          ← app shell (sidebar / bottom nav)
│  │  │  ├─ page.tsx            ← home feed
│  │  │  ├─ explore/page.tsx
│  │  │  ├─ search/page.tsx
│  │  │  ├─ notifications/page.tsx
│  │  │  ├─ messages/page.tsx           ← chat list
│  │  │  ├─ messages/[conversationId]/page.tsx  ← chat window
│  │  │  ├─ calls/page.tsx              ← call history
│  │  │  ├─ profile/[username]/page.tsx
│  │  │  ├─ profile/edit/page.tsx
│  │  │  ├─ saved/page.tsx
│  │  │  └─ settings/... (account, privacy, blocked, password)
│  │  └─ api/                   ← REST routes (see 05-API-SPEC.md)
│  │     ├─ auth/[...nextauth]/route.ts
│  │     ├─ auth/signup/route.ts
│  │     ├─ users/…, posts/…, comments/…, follows/…,
│  │     ├─ conversations/…, messages/…, notifications/…,
│  │     ├─ stories/…, calls/…, upload/…, socket-token/route.ts
│  ├─ components/
│  │  ├─ ui/                    ← shadcn/ui components
│  │  ├─ layout/ (Sidebar, BottomNav, TopBar)
│  │  ├─ posts/ (PostCard, PostComposer, CommentSection, LikeButton…)
│  │  ├─ profile/ (ProfileHeader, EditProfileForm, FollowButton…)
│  │  ├─ chat/ (ChatList, ChatWindow, MessageBubble, MessageInput,
│  │  │          TypingIndicator, VoiceRecorder, ReactionPicker…)
│  │  ├─ calls/ (IncomingCallModal, CallScreen, CallControls…)
│  │  ├─ stories/ (StoryRing, StoryViewer…)
│  │  └─ notifications/ (NotificationItem…)
│  ├─ hooks/ (useSocket, useWebRTC, useTyping, useInfiniteScroll…)
│  ├─ lib/ (prisma.ts, auth.ts, utils.ts, validations.ts, constants.ts)
│  ├─ store/ (zustand: useChatStore, useCallStore, useUIStore)
│  └─ types/ (shared TS types incl. socket event payloads)
├─ socket-server/
│  ├─ package.json (socket.io, prisma client or mysql2, jsonwebtoken)
│  ├─ src/index.ts              ← Socket.IO server (see 06-SOCKET-EVENTS.md)
│  ├─ src/handlers/ (chat.ts, presence.ts, calls.ts, notifications.ts)
│  └─ src/lib/ (db.ts, auth.ts)
├─ .env / .env.example          ← from 09-ENV-SETUP.md
├─ next.config.mjs, tailwind.config.ts, tsconfig.json
└─ package.json
```

## 3. Data Flow Rules

- **Reads** (feed, profiles, chat history) → REST API + TanStack Query.
- **Writes** (posts, likes, comments, follows) → REST API. After a successful write, the REST layer does NOT emit sockets; notifications for these are emitted by the socket server after the client emits `notify:send` **or** (preferred) the API route calls the socket server's internal HTTP endpoint `POST /internal/emit` with a shared `INTERNAL_API_SECRET`. Use the internal-endpoint approach so notifications work even for actions taken without an open socket.
- **Chat messages** → sent via Socket.IO only (socket server persists to MySQL, then broadcasts). History is loaded via REST. This keeps one write path for messages.
- **Calls** → signaling via Socket.IO; media flows peer-to-peer via WebRTC; call log rows written by the socket server.

## 4. Auth Flow

1. Signup `POST /api/auth/signup` → validate (Zod) → check username/email unique → bcrypt hash (cost 12) → create user → return 201. Client then calls NextAuth `signIn('credentials')` automatically.
2. NextAuth Credentials provider: find user by email OR username, `bcrypt.compare`, return JWT session containing `user.id`, `username`.
3. `GET /api/socket-token` (session required) → returns a 1-hour JWT signed with `NEXTAUTH_SECRET` containing `userId`. Client connects to Socket.IO with `auth: { token }`.
4. Socket server middleware verifies the token → attaches `socket.data.userId` → joins rooms: `user:{userId}` (personal room for notifications/calls) + all `conversation:{id}` rooms the user belongs to.

## 5. Media Uploads

- Use UploadThing (simplest with Next.js) or Cloudinary. Store only the final URL + metadata (width/height/duration) in MySQL (`Media` table or JSON fields as per schema).
- Client uploads directly to the provider (signed), then sends the URL to our API/socket. Validate provider URLs server-side (domain allow-list).
- Limits: avatar 5MB image; post image 10MB; post video 100MB; chat file 25MB; voice note recorded as `audio/webm` blob ≤ 5MB.

## 6. Scaling Notes (design for, don't build in v1)

- Socket.IO Redis adapter for multi-instance socket servers.
- Feed fan-out is read-time (fine up to ~100k users).
- Add DB read replica if needed; Prisma supports `datasources` extension later.
