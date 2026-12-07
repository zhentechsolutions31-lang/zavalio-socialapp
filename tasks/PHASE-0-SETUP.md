# PHASE 0 — Project Setup & Skeleton

**Goal:** A running Next.js app + running Socket.IO server + MySQL connected via Prisma, with the app shell (navigation) in place. No features yet.

**Read first:** `docs/03-ARCHITECTURE.md`, `docs/09-ENV-SETUP.md`, `docs/04-DATABASE-SCHEMA.md`.

## Tasks

- [ ] Initialize Next.js app: `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"`
- [ ] Install dependencies: `@prisma/client`, `next-auth`, `bcryptjs`, `@tanstack/react-query`, `zustand`, `react-hook-form`, `zod`, `@hookform/resolvers`, `socket.io-client`, `lucide-react`, `date-fns`, `clsx`, `tailwind-merge`
- [ ] Install dev dependencies: `prisma`, `@types/bcryptjs`
- [ ] Initialize shadcn/ui (`npx shadcn@latest init`) and add components: button, input, textarea, avatar, dialog, sheet, dropdown-menu, tabs, skeleton, toast/sonner, badge, scroll-area, separator, label, card, popover, switch
- [ ] Copy the Prisma schema from `docs/04-DATABASE-SCHEMA.md` into `prisma/schema.prisma`; create `.env` from `docs/09` (local MySQL); run `npx prisma migrate dev --name init` and `npx prisma generate`
- [ ] Create `src/lib/prisma.ts` (singleton client), `src/lib/utils.ts` (already from shadcn), `src/lib/constants.ts`
- [ ] Create the seed script from `docs/09 §4` (5 demo users, follows, posts, group chat) and run it
- [ ] Build the app shell in `src/app/(main)/layout.tsx`: desktop left sidebar + mobile bottom navigation + top bar (per `docs/08 §2–3`), with placeholder pages for: `/` (feed), `/explore`, `/search`, `/notifications`, `/messages`, `/calls`, `/profile/[username]`, `/settings`
- [ ] Set up TanStack Query provider + Zustand stores skeleton (`useUIStore`) + dark-mode toggle (class strategy)
- [ ] Create `socket-server/`: Node + TypeScript + `socket.io`, `jsonwebtoken`, `@prisma/client`; copy schema into `socket-server/prisma/schema.prisma`; server starts, has JWT auth middleware (verifies token, sets `socket.data.userId`, joins `user:{id}` room), logs connections, exposes `POST /internal/emit` guarded by `INTERNAL_API_SECRET`, and a `/health` endpoint
- [ ] Create `src/lib/socket.ts` (client singleton) and `useSocket` hook that fetches `/api/socket-token` (stub the API route to return a dev token signed with NEXTAUTH_SECRET for the logged-in demo user — real session wiring comes in Phase 1) and connects
- [ ] Show a small "socket connected" indicator in the top bar (dev only) proving the round trip works
- [x] Add `.env.example` files (app + socket server) exactly per `docs/09` — root file now documents Cloudinary as the upload provider per DECISIONS.md (docs/09 still names UploadThing; see DECISIONS.md "Uploads")
- [x] `README` in project root: how to run both servers + MySQL (from `docs/09 §2`)

## Acceptance Criteria

- [ ] `npm run dev` serves the app on :3000 with sidebar/bottom-nav shell and all placeholder routes rendering
- [ ] Socket server runs on :4000; browser shows "connected" state; server console logs the authenticated userId
- [ ] `npx prisma studio` shows the seeded users/posts
- [ ] `npm run build` passes in both projects
- [ ] Layout is responsive: 360px width shows bottom nav, ≥1024px shows sidebar
