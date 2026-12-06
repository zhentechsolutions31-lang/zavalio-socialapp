# PHASE 3 — Social Graph: Follow, Search, Suggestions, Block/Mute

**Goal:** Complete the people layer — follows (incl. private-account requests), lists, search, suggestions, blocking and muting — and make every earlier feature respect it.

**Read first:** `docs/02-FEATURES.md §D`, `docs/05-API-SPEC.md` (Users section).

## Tasks

### API

- [x] `POST/DELETE /api/users/[id]/follow` — public: instant Follow; private: FollowRequest (409 if already following/requested; cannot follow self; blocked either way → 403). Follow creates FOLLOW notification; request creates FOLLOW_REQUEST notification
- [x] Follow requests: `GET /api/users/me/follow-requests`, accept (create Follow + notify), decline (delete request)
- [x] `GET /api/users/[id]/followers` and `/following` — cursor lists with per-row state (isFollowedByMe etc.); hide blocked users from lists
- [x] `GET /api/users/search?q=` — prefix/contains match on name + username, exact-username match first, exclude blocked-both-ways
- [x] `GET /api/users/suggestions` — rank by mutual followers count, then follower count; exclude self, already-followed, blocked, muted, and users who blocked me
- [x] Block/unblock endpoints + `GET /api/users/me/blocked`: blocking deletes Follow rows both ways, FollowRequests, mutes, and notifications between the pair
- [x] Mute/unmute endpoints
- [x] Retrofit checks: feed excludes blocked/muted; blocked profiles return unavailable; post detail/comments enforce block rules; follow controls hide when blocked; notification creation/emission suppresses blocked pairs

### UI

- [x] `FollowButton` component with states: Follow / Following (dropdown: Unfollow) / Requested (tap = cancel request) / Follow Back; used on profile, lists, search, suggestions
- [x] Profile header shows real follower/following counts; counts open searchable list pages
- [x] Private account: non-follower sees "This account is private — follow to see their posts" and no posts/media
- [x] Follow Requests page (also surfaced in Notifications area) with Accept/Decline
- [x] Search page: debounced input, recent searches (localStorage), user + hashtag results, empty states
- [x] Suggestions: desktop home rail with 5 users + See all, full suggestions page, session dismissals
- [x] Settings → Blocked users page with Unblock; profile menu: Block / Mute / Report; post menu: Mute author / Block author
- [x] Account privacy toggle wired in Settings → Privacy (`isPrivate`); existing followers stay

## Acceptance Criteria

Behavioral acceptance requires authenticated database flows. These boxes remain open until MySQL is available.

- [ ] Follow a public account → instant; their posts appear in my feed; unfollow removes them
- [ ] Follow a private account → "Requested"; owner accepts → I see their posts; decline → request disappears silently for me
- [ ] Followers/following lists show correct users and follow-back states
- [ ] Search finds users by partial name and username; blocked users never appear
- [ ] Blocking a user: we unfollow each other, I can't view their profile/posts, they can't view mine; unblocking restores viewing (not follows)
- [ ] Muting a user hides their posts from my feed while I still follow them
- [ ] Suggestions show sensible people (mutuals first) and exclude followed/blocked
- [x] `npm run build` passes

## Verification

- [x] `npm run lint`
- [x] `npm run typecheck`
- [x] `npx prisma validate`
- [x] Socket server `npm run build`
- [x] Next.js production `npm run build` and production startup
- [x] Unauthenticated protected-page redirects and API authentication checks
- [ ] Authenticated Phase 2/3 end-to-end flows — blocked because MySQL at `localhost:3306` is unavailable
