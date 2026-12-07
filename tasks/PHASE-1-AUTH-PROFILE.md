# PHASE 1 — Authentication & Profile

**Goal:** Users can sign up (no email verification), log in, and fully manage their profile.

**Read first:** `docs/01-PRD.md §3–4`, `docs/05-API-SPEC.md` (Auth + Users sections), `docs/08-UI-UX.md`.

## Tasks

### Auth
- [ ] `POST /api/auth/signup` per spec: Zod validation, username format rules, unique username/email (409 with field name), bcrypt(12) hash, create user, 201 response. Rate-limit this route (10/min/IP, in-memory limiter is fine)
- [ ] NextAuth config (`src/lib/auth.ts` + `app/api/auth/[...nextauth]/route.ts`): Credentials provider accepting `identifier` (email OR username) + password; JWT session with `id` and `username` in token/session callbacks; 30-day maxAge
- [ ] Pages: `/signup` and `/login` (in `(auth)` group) — React Hook Form + Zod, inline errors, show/hide password, loading states; after signup, auto `signIn` and redirect to `/`
- [ ] Route protection: middleware redirects unauthenticated users from `(main)` routes to `/login`; logged-in users visiting `/login` go to `/`
- [ ] `GET /api/socket-token` — real implementation (session → 1h JWT with userId)
- [ ] Logout in sidebar/profile menu (NextAuth `signOut`)

### Profile
- [ ] `GET /api/users/me`, `PATCH /api/users/me` per spec (incl. username change with uniqueness + format validation)
- [ ] `GET /api/users/[username]` public profile endpoint (hide email; respect blocks — full block logic lands in Phase 3, stub the check now)
- [ ] Profile page `/profile/[username]`: header per `docs/08` (cover, avatar, name, username, bio, website/location links, counts, Edit Profile button for own profile; Follow button placeholder wired in Phase 3)
- [x] Edit profile page `/profile/edit`: form for all fields + avatar/cover upload via Cloudinary signed upload (`avatars` folder) with preview; save → toast + back to profile (also mounted at `/settings/profile` with the same form)
- [ ] Profile tabs shell: Posts / Media / Saved / Liked (content lands in Phase 2; show empty states)
- [ ] Settings → Change password: `PATCH /api/users/me/password` + settings page form
- [ ] Default avatar: generated initials avatar (colored circle with initials) when `avatarUrl` is null — implement as a reusable `UserAvatar` component used app-wide

## Acceptance Criteria

- [ ] New user signs up and lands logged-in on the home page without any verification step
- [ ] Duplicate username and duplicate email each produce a clear inline error
- [ ] Login works with both email and username; wrong password shows a generic error
- [ ] Refreshing the browser keeps the session; logging out returns to /login and protected pages redirect
- [ ] Profile edits (bio, avatar, cover, name) persist and show on the public profile page
- [ ] Changing username updates the profile URL; old URL 404s
- [ ] Password change works; old password no longer logs in
- [ ] `npm run build` passes; no `passwordHash` appears in any API response (check network tab)
