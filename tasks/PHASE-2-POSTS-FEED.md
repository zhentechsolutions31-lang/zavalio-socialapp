# PHASE 2 — Posts, Feed & Comments

**Goal:** Full posting system — create posts with media, home feed, likes, comments, saves, hashtags/mentions.

**Read first:** `docs/02-FEATURES.md §C`, `docs/05-API-SPEC.md` (Posts + Comments), `docs/08-UI-UX.md §4`.

## Tasks

### API
- [ ] `POST /api/posts` (media via UploadThing `postMediaUploader`: images ≤10 or 1 video; validate provider URL host) — parse `#hashtags` (sync PostHashtag) and `@mentions` (create MENTION notifications via internal emit)
- [ ] `GET /api/posts/feed` (following + self, exclude blocked/muted, cursor pagination), `GET /api/posts/explore`
- [ ] `GET/PATCH/DELETE /api/posts/[id]` with ownership + privacy checks; PATCH re-parses hashtags/mentions and sets `editedAt`
- [ ] Like/unlike post + likers list; save/unsave + `GET /api/users/me/saved`
- [ ] Comments: list (top-level + reply counts), create (with COMMENT / COMMENT_REPLY / MENTION notifications), replies list, edit, delete (author or post owner), like/unlike, pin/unpin (post owner, one pinned per post)
- [ ] `GET /api/hashtags/[tag]`
- [ ] Notification creation helper in the app (`src/lib/notify.ts`) that writes the Notification row AND calls the socket server `POST /internal/emit` — used by all routes in this and later phases

### UI
- [x] `PostComposer`: avatar + expanding textarea, media attach with previews (remove/reorder images), character count, location input (optional), Post button with upload progress; on submit, prepend the new post to the feed (optimistic)
- [x] `PostCard` per `docs/08 §4`: header + menu (copy link, save, report stub, delete/edit for owner), media carousel (swipe + dots) / video (IntersectionObserver autoplay muted, tap to unmute), double-tap-to-like heart animation, action row, likes summary ("Liked by @x and N others" → likers modal), caption with linked hashtags/mentions, comments preview
- [x] Home feed page: composer on top, infinite scroll (IntersectionObserver + TanStack Query `useInfiniteQuery`), skeleton cards while loading, empty state ("Follow people to see their posts" + suggestions teaser)
- [ ] Post detail: route `/post/[id]` (page on desktop, same view reused) with full `CommentSection`: comment input, comment rows (avatar, name, body, like button + count, reply button, time), replies expandable, pinned comment first with 📌 label
- [ ] Explore page: media grid (3 cols), tap → post detail
- [ ] Profile Posts/Media tabs now show real data; Saved page shows saved posts grid/list
- [ ] Hashtag page: header with post count + grid
- [ ] Report dialog (reason radio list) → `POST /api/reports`

## Acceptance Criteria

- [ ] Create a post with 3 images and one with a video; both render correctly in feed, profile, and explore
- [ ] Feed only shows own + followed users' posts (verify with 2 demo accounts), loads more on scroll without duplicates
- [ ] Like/unlike updates count instantly and persists after refresh; likers modal lists correctly
- [ ] Comment + reply + comment-like + pin all work; notifications are created (visible in DB / Phase 6 UI later)
- [ ] Hashtag in a caption links to a working hashtag page; @mention creates a MENTION notification row
- [ ] Save a post → appears in Saved; unsave removes it
- [ ] Deleting my post removes it everywhere; I cannot edit/delete another user's post (403)
- [ ] `npm run build` passes in both projects
