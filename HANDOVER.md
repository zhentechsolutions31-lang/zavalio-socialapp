# Zavalio — Handover

Last updated: 2026-12-07 (Phase 7 polish). This is the short handover note
required by `tasks/PHASE-7-POLISH-DEPLOY.md`. It contains variable **names**
only — no secret values, no credentials.

## 1. What this is

Zavalio is a social app — make new friends and stay close: chat one-to-one
and in groups, voice/video calls, Lives, stories, posts, notifications.
Live domain (app): `https://zavalio.co` (see `src/app/layout.tsx`).

## 2. Architecture recap

- **Next.js 16.4.6, App Router** (`src/app/`). React Server Components +
  client components; TanStack Query talks to the REST API routes under
  `src/app/api/`. Styling is Tailwind CSS v4 with design tokens in
  `src/app/globals.css` (Tagged brand teal `#00838F`, gradient
  `#009688 → #00838F → #0F68A9`, Lato, pill buttons, light + dark mode).
- **Database: MySQL 8 via Prisma** (`prisma/schema.prisma`,
  `prisma/migrations/`). Prisma Client is created in `src/lib/prisma.ts`.
- **Auth: next-auth (Auth.js), JWT strategy, credentials provider**
  (`src/lib/auth.ts`). Sessions are stateless JWTs, 30-day max age.
  Passwords are hashed; `passwordHash` is never returned to clients.
- **Realtime: separate Socket.IO server** (`socket-server/`, TypeScript,
  `tsx watch` in dev). It shares the MySQL database and the
  `NEXTAUTH_SECRET` with the app, verifies the NextAuth JWT (or a
  short-lived socket token from `GET /api/socket-token`) before accepting a
  connection, and never trusts client-sent user IDs. It handles chat,
  presence, typing, notifications and call signalling. The Next.js app
  talks to it via an internal emit endpoint guarded by
  `INTERNAL_API_SECRET`.
- **Calls: WebRTC peer-to-peer** (`src/hooks/useWebRTC.ts`,
  `src/components/calls/`). Signalling goes through the socket server;
  media is P2P. Google STUN by default; TURN via coturn (or a hosted
  TURN provider) for NAT traversal between different networks.
- **Uploads: Cloudinary, signed client-side uploads** (`src/lib/upload.ts`,
  `src/lib/cloudinary.ts`, `POST /api/uploads/sign`). The client asks the
  API for a signed payload, then uploads the file straight to Cloudinary.
  Server-side host allow-list + type/size validation is enforced in every
  consumer endpoint. (`.env.example` also lists an `UPLOADTHING_TOKEN`
  entry; UploadThing is not wired up — Cloudinary is the active provider.)
- **State:** Zustand stores in `src/store/` (`useCallStore`,
  `useChatStore`, `useStoryStore`, `useUIStore`).

## 3. Environment inventory (names only)

Copy `.env.example` to `.env` / `.env.local` and fill in real values.
Never commit `.env` files. Only `NEXT_PUBLIC_*` variables reach the browser.

| Variable | Used by |
| --- | --- |
| `DATABASE_URL` | App + socket server (Prisma, MySQL 8) |
| `NEXTAUTH_URL` | App (next-auth base URL) |
| `NEXTAUTH_SECRET` | App + socket server (JWT signing/verification — must match) |
| `NEXT_PUBLIC_SOCKET_URL` | Browser (Socket.IO client URL) |
| `SOCKET_PORT` | Socket server (default `4000`) |
| `INTERNAL_API_SECRET` | App → socket server internal emit endpoint |
| `CLOUDINARY_CLOUD_NAME` | App (signed uploads) |
| `CLOUDINARY_API_KEY` | App (signed uploads) |
| `CLOUDINARY_API_SECRET` | App (signed uploads, server-side only) |
| `NEXT_PUBLIC_TURN_URL` | Browser (WebRTC TURN server URL, optional in dev) |
| `NEXT_PUBLIC_TURN_USERNAME` | Browser (TURN username) |
| `NEXT_PUBLIC_TURN_CREDENTIAL` | Browser (TURN credential) |
| `UPLOADTHING_TOKEN` | Listed in `.env.example` only — not used (see §2) |

Production secrets must differ from dev (`NEXTAUTH_SECRET`,
`INTERNAL_API_SECRET`, `DATABASE_URL` with a dedicated MySQL user, not
root). Full per-environment setup: `docs/09-ENV-SETUP.md`.

## 4. How to run (development)

Prerequisites: Node.js, MySQL 8 running locally.

```bash
# 1. App
cp .env.example .env.local   # fill in values
npm install
npx prisma migrate dev       # apply migrations (or `npm run db:push` for a quick prototype DB)
npm run db:seed              # optional demo data — refuses to run when NODE_ENV=production
npm run dev                  # Next.js on http://localhost:3000

# 2. Socket server (second terminal)
cd socket-server
npm install
npm run dev                  # Socket.IO on http://localhost:4000
```

Useful scripts (repo root): `npm run build` (`prisma generate && next
build`), `npm run start`, `npm run typecheck` (`tsc --noEmit`),
`npm run lint`, `npm run db:deploy` (`prisma migrate deploy`),
`npm run db:studio`. Socket server: `npm run build` (`tsc`),
`npm run start` (`node dist/index.js`).

## 5. How to deploy (summary — see `docs/10-DEPLOYMENT.md`)

- **Topology (v1):** Next.js app on a VPS (PM2/Docker) or Vercel; socket
  server as a separate long-lived process (VPS / Railway / Render);
  MySQL 8 on the same VPS (Docker), PlanetScale or Railway; media on
  Cloudinary; TURN via coturn on the VPS.
- **App:** `npm ci && npx prisma migrate deploy && npm run build`,
  then `pm2 start npm --name social-app -- start` (port 3000).
- **Socket server:** `cd socket-server && npm ci && npm run build`,
  then `pm2 start npm --name social-socket -- start` (port 4000).
- **Reverse proxy:** Nginx or Caddy in front, HTTPS via Let's Encrypt on
  both the app and socket domains, with WebSocket upgrade headers (`WSS`)
  on the socket proxy.
- **coturn:** install on the VPS, open UDP/TCP 3478 and the relay range,
  set the `NEXT_PUBLIC_TURN_*` variables.
- **Seed safety:** `prisma/seed.ts` exits immediately when
  `NODE_ENV=production` — confirm it stays disabled in production.
- **Production env:** `NEXTAUTH_URL` / `NEXT_PUBLIC_SOCKET_URL` pointing
  at the live domains, production `DATABASE_URL`, fresh
  `NEXTAUTH_SECRET` / `INTERNAL_API_SECRET`.

## 6. Known limitations

- **Logout everywhere is not implemented (v1).** Sessions are stateless
  JWTs with no `sessionVersion`/denylist, so changing a password or
  signing out does not invalidate JWTs already issued on other devices.
  Accepted for v1; a future iteration can add a per-user `sessionVersion`
  column compared in the `jwt` callback and bumped on password change /
  "log out everywhere". See `DECISIONS.md`.
- **Rate limiter is single-instance, in-memory**
  (`src/lib/rate-limit.ts`: auth routes 10/min/IP, signup 10/min/IP,
  post/comment creation 30/min/user, socket message limit). A shared
  Redis-backed store is required if the app is scaled horizontally.
- **Single socket instance.** The socket server keeps in-memory presence
  and rate-limit state; v1 scale is one instance. Horizontal scaling
  needs a shared adapter/store.
- **Lighthouse has not been run on live URLs yet.** The mobile
  performance target (≥ 80 on home + profile) is still unverified.
- **Production smoke test not done yet.** The full flow in
  `tasks/PHASE-7-POLISH-DEPLOY.md` (signup → edit profile → post with
  image → follow/like/comment → chat with ticks + voice note → audio call
  → video call → story → notifications, plus a call between two different
  networks with one side on mobile data) still has to be run by the user
  on his machine against the production deployment.
- **JWTs issued before deactivation stay valid until they expire.**
  Deactivation blocks sign-in and hides the account, but the client calls
  `signOut()` immediately after deactivating to drop the local session.
- **Full responsive walk not done.** The 360px / 768px / 1280px / 1920px
  pass (no horizontal scroll, no clipped controls, chat 3-pane behaviour)
  still needs a live run. Dialogs already render as bottom sheets on
  mobile (CSS in `src/app/globals.css`).
- **No `passwordHash`/other users' emails in API responses** — re-audited
  in Phase 7; keep it that way when adding routes (session check,
  ownership checks, Zod validation on every route).

## 7. DECISIONS.md summary

`DECISIONS.md` is the living log of product/engineering decisions and v1
limitations. In short:

- **Auth:** logout-everywhere not implemented (stateless JWTs, see §6);
  deactivated accounts set `User.isDeactivated`, block sign-in with a
  dedicated error code, and are hidden from feeds/search/suggestions/
  presence.
- **Notifications:** "mute all message notifications" is stored on
  `User.muteAllNotifications` and enforced at notification-creation time
  (REST `notify()` and the socket server's message-notification creator).
  Messages are still delivered in real time; only the `NEW_MESSAGE`
  alert is suppressed.
- **Rate limiting:** in-memory fixed-window limiter, single-instance
  only (see §6).
- **Deployment:** PM2/Docker, Nginx/Caddy + WSS, coturn/TURN, production
  DB and secrets, Lighthouse on live URLs, and this handover note are
  tracked in `tasks/PHASE-7-POLISH-DEPLOY.md` and require live
  infrastructure.

## 8. Where to look next

- Product/spec docs: `docs/01-PRD.md` … `docs/10-DEPLOYMENT.md`
  (do not modify while building).
- Remaining work: `tasks/PHASE-7-POLISH-DEPLOY.md`.
- Decisions/limitations: `DECISIONS.md`.
- Brand/design system: `zavalio-social-antigravity/01-brand-and-design-system.md`
  (outside this repo).
