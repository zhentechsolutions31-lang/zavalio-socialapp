# Social Media App — Complete Build Documentation

A full-featured social media application built with **Next.js + Prisma + MySQL**, with real-time chat and audio/video calls via **Socket.IO + WebRTC**.

This folder contains **everything** needed to build the app — requirements, architecture, database schema, API spec, socket events, UI rules, and step-by-step phase tasks written for **Google Antigravity** (or any AI coding agent / developer).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14+ (App Router, TypeScript) |
| Styling | Tailwind CSS + shadcn/ui |
| Database | MySQL 8 (via Prisma ORM) |
| Auth | NextAuth.js (Credentials provider) — **no email verification**, signup + login only |
| Passwords | bcryptjs hashing |
| Real-time | Socket.IO (custom Node server) |
| Calls | WebRTC (peer-to-peer) + Socket.IO signaling |
| File uploads | UploadThing or Cloudinary (images, videos, voice notes, chat files) |
| State / data fetching | TanStack Query (React Query) + Zustand (UI/chat state) |
| Forms / validation | React Hook Form + Zod |
| Icons | lucide-react |

---

## Documentation Map

| File | What it covers |
|---|---|
| `docs/01-PRD.md` | Product requirements, user stories, scope, non-goals |
| `docs/02-FEATURES.md` | Every feature in detail (auth, posts, chat, calls, notifications…) |
| `docs/03-ARCHITECTURE.md` | System architecture, folder structure, how Socket.IO runs with Next.js |
| `docs/04-DATABASE-SCHEMA.md` | Complete Prisma schema + table explanations + indexes |
| `docs/05-API-SPEC.md` | Every REST endpoint with request/response examples |
| `docs/06-SOCKET-EVENTS.md` | All Socket.IO events, payloads, rooms, presence, typing, receipts |
| `docs/07-WEBRTC-CALLS.md` | Audio/video call flow, signaling, call states, TURN/STUN |
| `docs/08-UI-UX.md` | Design system, responsive rules, **chat UI behavior system** |
| `docs/09-ENV-SETUP.md` | Environment variables, local setup steps, commands |
| `docs/10-DEPLOYMENT.md` | Production deployment (app + socket server + MySQL + TURN) |
| `ANTIGRAVITY-MASTER-PROMPT.md` | Master instructions to give Antigravity before starting |
| `tasks/PHASE-0 … PHASE-7` | Phase-by-phase task files — feed one phase at a time to Antigravity |

---

## Run locally

From `docs/09-ENV-SETUP.md §2`:

```bash
# 1. MySQL 8: create the database (or use an existing local MySQL)
docker run --name social-mysql -e MYSQL_ROOT_PASSWORD=password \
  -e MYSQL_DATABASE=social_app -p 3306:3306 -d mysql:8
# (or: CREATE DATABASE social_app;)

# 2. Main app
npm install
cp .env.example .env        # fill in values (see docs/09 §1)
npx prisma migrate deploy   # applies the migrations in prisma/migrations/
# (or: npx prisma db push — for dev only, skips the migration history)
npm run dev                 # http://localhost:3000

# 3. Socket server (second terminal)
cd socket-server
npm install
cp .env.example .env        # same DATABASE_URL / NEXTAUTH_SECRET / INTERNAL_API_SECRET
npm run dev                 # http://localhost:4000
```

---

## How to Build With Antigravity

1. Create the project folder and put this whole documentation folder inside it as `/docs`.
2. Open `ANTIGRAVITY-MASTER-PROMPT.md`, copy its content, and give it to Antigravity as the first instruction.
3. Then feed the phase files **in order**: `tasks/PHASE-0-SETUP.md` → `PHASE-1` → … → `PHASE-7`.
4. After each phase, run the **Acceptance Criteria** checklist at the bottom of that phase file. Do not move to the next phase until all criteria pass.
5. Keep `docs/` files unchanged during the build — they are the single source of truth. If a conflict appears, the docs win.

## Build Phases (summary)

| Phase | Deliverable |
|---|---|
| Phase 0 | Project setup: Next.js, Tailwind, Prisma + MySQL, Socket.IO server skeleton |
| Phase 1 | Auth (signup/login, no email verification) + user profile (create/update) |
| Phase 2 | Posts & feed: create post, media, like, comment, share, save |
| Phase 3 | Social graph: follow/unfollow, search, suggestions, block/mute |
| Phase 4 | Real-time chat: 1-to-1 + group messaging, Socket.IO, full chat behavior |
| Phase 5 | Audio & video calls: WebRTC 1-to-1, call UI, call history |
| Phase 6 | Notifications (real-time) + Stories (24h) |
| Phase 7 | Polish: responsive pass, dark mode, performance, security, deployment |

---

## Core Rules (never break)

- **No email verification.** Signup = name + username + email + password → account active immediately.
- Passwords are **always** hashed (bcrypt). Never store or log plain passwords.
- Every API route checks the session server-side. Never trust a `userId` sent from the client.
- All lists (feed, comments, messages) use **cursor pagination**.
- Chat must feel instant: **optimistic UI** for sending messages, then reconcile with the server ack.
- Mobile-first responsive: the app must be fully usable at 360px width.
