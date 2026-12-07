# PHASE 7 — Polish, Hardening & Deployment

**Goal:** Production-ready: full responsive pass, performance, security hardening, and a live deployment per `docs/10-DEPLOYMENT.md`.

**Read first:** `docs/08-UI-UX.md` (all), `docs/10-DEPLOYMENT.md`, `docs/01-PRD.md §5`.

## Tasks

### Responsive & UX pass
- [ ] Walk every screen at 360px, 768px, 1280px, 1920px: no horizontal scroll, no clipped controls, chat 3-pane behaves, modals become bottom sheets on mobile
  - Note 2026-12-07: bottom-sheet part done — all Base UI Dialogs dock to the bottom below `sm` via CSS in `src/app/globals.css`. The full multi-width walk still needs a live run.
- [ ] Skeleton loaders on: feed, post detail, profile, chat list, chat history, notifications, calls, explore, search
- [ ] Empty states with CTAs on every list (feed, saved, notifications, calls, chats, followers, search)
- [x] Toast confirmations for: post published/deleted, profile saved, link copied, user blocked/muted, message deleted
- [x] Custom 404 page + error boundary page in app style; loading.tsx for main routes
- [ ] Keyboard: Esc closes modals/viewers; focus trap in dialogs; aria-labels on all icon buttons; check contrast in dark mode
  - Note 2026-12-07 (partial): Esc + focus trap verified as library-provided for all Base UI Dialogs (`useDismiss` with `escapeKey`, `FloatingFocusManager` modal trap); Esc added to the custom overlays — IncomingCallModal (Esc declines, plus a Tab focus trap) and CallScreen (Esc dismisses only the already-ended screen, never ends an active call). Still open: aria-label audit on all icon buttons and the dark-mode contrast check.

### Performance
- [ ] All images via `next/image` (or provider transforms) with proper sizes; avatars small variants
- [x] Code-split heavy client pieces: emoji picker, story viewer, call screen (dynamic imports)
  - Done 2026-12-07: story viewer + composer were already split (`StoriesLazy.tsx`); call screen split via `next/dynamic` (`ssr: false`) in `CallProvider.tsx`, mounted only when a call is active. The emoji picker needs no split — it is a 10-emoji inline list in `MessageComposer.tsx`, not a library.
- [ ] Feed/chat queries: confirm no N+1 in Prisma (use `include`/`select` deliberately); add any missing indexes found via slow-query log
- [ ] Lighthouse (mobile) on home + profile: performance ≥ 80; fix the top issues
  - Note 2026-12-07: not run — needs live production URLs.

### Security hardening
- [x] Rate limits: auth routes (10/min/IP), signup, message socket limit ✓; add basic limit on post/comment creation (30/min/user)
- [x] Re-audit every API route: session check, ownership checks, Zod validation, no `passwordHash`/other users' email in responses
- [x] Upload validation: server-side host allow-list + type/size enforced in every consumer endpoint
- [x] Security headers via `next.config.mjs` (X-Frame-Options DENY except self media, X-Content-Type-Options, Referrer-Policy); CORS on socket server restricted to the app origin
- [ ] Secrets: `.env` files not committed (`.gitignore` verified); production secrets differ from dev

### Settings completion
- [x] Settings pages finished: Account (email display, deactivate account → sets isDeactivated, blocks login with a clear message), Privacy (private account, show last seen, who can message), Notifications (mute all message notifications toggle — store on User as `muteAllNotifications` via migration if not present), Blocked users, Change password, Logout everywhere (invalidate by rotating a `sessionVersion`? — v1 acceptable: document limitation in DECISIONS.md and skip)

### Deployment
- Note 2026-12-07: all items below need live infrastructure / a production deployment — none run yet.
- [ ] Production env files created per `docs/10`; MySQL production DB + dedicated user; `prisma migrate deploy` in pipeline
- [ ] PM2 (or Docker) processes for app + socket server; Nginx/Caddy reverse proxies with WSS support; HTTPS via Let's Encrypt on both domains
- [ ] coturn installed and configured; TURN env vars set; verify a call between two different networks (one on mobile data)
- [ ] Seed script confirmed disabled under `NODE_ENV=production`
- [ ] Smoke test on production URLs: signup → edit profile → post with image → second user follows, likes, comments → chat with ticks + voice note → audio call → video call → story → notifications
  - Note 2026-12-07: not run — needs the production deployment first; the user runs this on his machine.

## Acceptance Criteria

- [ ] All smoke tests pass on the production deployment (document the URLs in the project README)
- [ ] No console errors on the main flows; `npm run build` clean in both projects
- [ ] Mobile Lighthouse performance ≥ 80 on home feed
  - Note 2026-12-07: not run — needs live production URLs.
- [x] A short `HANDOVER.md` is written: architecture recap, env inventory (names only, no secret values), how to run/deploy, known limitations (e.g. logout-everywhere, single socket instance), and the DECISIONS.md summary
  - Done 2026-12-07: `HANDOVER.md` at the repo root.
