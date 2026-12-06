# ANTIGRAVITY — MASTER PROMPT

**Copy everything below the line and paste it as the FIRST instruction to Antigravity. Then give it one phase file at a time from `/tasks`.**

---

You are building a complete social media application for me. All specifications live in the `/docs` folder of this project. **Read these files completely before writing any code**, in this order:

1. `docs/01-PRD.md` — what the product is
2. `docs/02-FEATURES.md` — every feature
3. `docs/03-ARCHITECTURE.md` — stack, folder structure, data-flow rules
4. `docs/04-DATABASE-SCHEMA.md` — the exact Prisma schema to use
5. `docs/05-API-SPEC.md` — every REST endpoint
6. `docs/06-SOCKET-EVENTS.md` — every Socket.IO event and the message flow
7. `docs/07-WEBRTC-CALLS.md` — call signaling and UI states
8. `docs/08-UI-UX.md` — design system and the chat behavior system
9. `docs/09-ENV-SETUP.md` — environment variables and setup commands
10. `docs/10-DEPLOYMENT.md` — production requirements

## Non-negotiable rules

1. **Stack:** Next.js (App Router, TypeScript), Tailwind CSS + shadcn/ui, Prisma + MySQL, NextAuth credentials auth, Socket.IO (separate `socket-server/` app), WebRTC for calls. Do not substitute other technologies.
2. **NO email verification, no OTP.** Signup (name, username, email, password) activates the account immediately.
3. Use the Prisma schema from `docs/04` **exactly** (you may add indexes, not remove fields).
4. Implement endpoints and socket events with the **exact names and payloads** in `docs/05` and `docs/06`. Do not rename events.
5. Every API route must verify the session server-side and validate input with Zod. Never trust client-sent user IDs.
6. Passwords: bcrypt hash only. Never return `passwordHash` in any response.
7. All lists use cursor pagination as specified.
8. Chat must use optimistic UI with `clientTempId` reconciliation, exactly as in `docs/06`.
9. Mobile-first responsive per `docs/08`. Every screen must work at 360px width.
10. TypeScript strict mode. No `any` unless unavoidable (comment why).
11. After finishing each phase, run `npm run build` in BOTH the main app and the socket server, fix all errors, and verify every **Acceptance Criteria** item in that phase file before telling me the phase is done.
12. Work **one phase at a time**. I will give you the phase files (`tasks/PHASE-*.md`) one by one. Do not start a later phase early, and do not skip tasks within a phase.
13. If a spec detail is ambiguous, choose the option that matches WhatsApp/Instagram behavior and note your choice in a `DECISIONS.md` file — do not silently invent a different feature.
14. Do not modify anything inside `/docs`. If you believe a doc is wrong, tell me instead of changing it.
15. Commit-ready code: small components, shared types in `src/types`, no duplicated logic between the app and socket server (duplicate only the Prisma schema access — the socket server uses its own Prisma client generated from the same schema file copied into `socket-server/prisma/`).

Start by confirming you have read the docs, then wait for me to give you `tasks/PHASE-0-SETUP.md`.
