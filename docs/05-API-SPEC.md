# 05 — REST API Specification

Base: `/api`. All routes except signup/login require a valid NextAuth session (cookie). All responses are JSON. Errors: `{ "error": "message" }` with proper HTTP status (400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 429 rate-limited).

**Pagination (all lists):** query params `?cursor=<id>&limit=<n>` (default limit 20, max 50). Response: `{ "items": [...], "nextCursor": "<id|null>" }`.

**Current user object (`UserDTO`):** never expose `passwordHash` or email of other users.

```json
{
  "id": "…",
  "name": "Ali Raza",
  "username": "ali.raza",
  "avatarUrl": "https://…",
  "bio": "…",
  "isPrivate": false,
  "followersCount": 120,
  "followingCount": 98,
  "postsCount": 34,
  "isFollowedByMe": true,
  "isFollowingMe": false,
  "isBlocked": false
}
```

---

## Auth

### POST /api/auth/signup

Body: `{ name, username, email, password, dateOfBirth?, gender? }`

- Validate: username format (see PRD), email format, password ≥ 8.
- 409 if username or email taken (say which one).
- Hash password (bcrypt, 12 rounds). Create user. **No verification email is sent.**
- Response 201: `{ "user": UserDTO }` → client auto-signs-in via NextAuth credentials.

### NextAuth: POST /api/auth/[...nextauth] (built-in)

Credentials provider: `identifier` (email or username) + `password`.

### GET /api/socket-token

Session required. Response: `{ "token": "<jwt, 1h>", "socketUrl": "http://localhost:4000" }`.

---

## Users & Profile

| Method & Path                                                   | Description                                                                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/users/me                                               | My full profile + settings fields                                                                                                                       |
| PATCH /api/users/me                                             | Update profile: name, username (unique check), bio, website, location, avatarUrl, coverUrl, dateOfBirth, gender, isPrivate, showLastSeen, whoCanMessage |
| PATCH /api/users/me/password                                    | `{ currentPassword, newPassword }` → verify + rehash                                                                                                    |
| GET /api/users/[username]                                       | Public profile (respect privacy + blocks)                                                                                                               |
| GET /api/users/[username]/posts                                 | Their posts (cursor) — private accounts: only if I follow them                                                                                          |
| GET /api/users/search?q=&limit=                                 | Search users by name/username                                                                                                                           |
| GET /api/users/suggestions                                      | Suggested users (mutual-follower ranked, exclude blocked/followed)                                                                                      |
| POST /api/users/[id]/follow                                     | Follow, or create FollowRequest if private → `{ "state": "following"                                                                                    | "requested" }` |
| DELETE /api/users/[id]/follow                                   | Unfollow / cancel request                                                                                                                               |
| GET /api/users/[id]/followers · /following                      | Lists (cursor), each row a UserDTO + follow-back state                                                                                                  |
| GET /api/users/me/follow-requests                               | Pending requests to me                                                                                                                                  |
| POST /api/users/me/follow-requests/[senderId]/accept · /decline | Accept → creates Follow; decline → deletes request                                                                                                      |
| POST /api/users/[id]/block · DELETE (unblock)                   | Block also deletes follows both ways, follow requests, mutes, and notifications between the pair                                                        |
| GET /api/users/me/blocked                                       | My blocked list                                                                                                                                         |
| POST /api/users/[id]/mute · DELETE                              | Mute/unmute                                                                                                                                             |

Relationship routes share Next.js's single `[username]` dynamic segment, but the segment accepts either a user ID or a username. The URL shape is unchanged; `[id]` above describes the identifier accepted by the endpoint. Exact IDs take precedence if a username matches another user's ID.

## Posts

| Method & Path                      | Description                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /api/posts                    | `{ caption?, location?, media: [{url,type,width,height,duration}], taggedUserIds? }` → parse hashtags/mentions, create notifications for mentions/tags. 201 PostDTO |
| GET /api/posts/feed                | Home feed (following + self), cursor                                                                                                                                |
| GET /api/posts/explore             | Public posts ranked by (likes×2 + comments) / age                                                                                                                   |
| GET /api/posts/[id]                | Post detail (privacy/block checks)                                                                                                                                  |
| PATCH /api/posts/[id]              | Owner only: caption, location (re-parse hashtags/mentions), set editedAt                                                                                            |
| DELETE /api/posts/[id]             | Owner only                                                                                                                                                          |
| POST /api/posts/[id]/like · DELETE | Like/unlike → `{ likesCount, likedByMe }`; like creates POST_LIKE notification (not for own post)                                                                   |
| GET /api/posts/[id]/likes          | Likers list                                                                                                                                                         |
| POST /api/posts/[id]/save · DELETE | Bookmark/unbookmark                                                                                                                                                 |
| GET /api/users/me/saved            | My saved posts (cursor)                                                                                                                                             |
| GET /api/hashtags/[tag]            | Posts with hashtag (cursor)                                                                                                                                         |

**PostDTO:**

```json
{ "id": "…", "author": UserDTO, "caption": "…", "location": "…",
  "media": [{ "url": "…", "type": "IMAGE", "width": 1080, "height": 1080 }],
  "likesCount": 42, "commentsCount": 7, "likedByMe": false, "savedByMe": true,
  "createdAt": "2026-11-27T10:00:00Z", "editedAt": null }
```

## Comments

| Method & Path                         | Description                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GET /api/posts/[id]/comments          | Top-level comments (cursor), each with `repliesCount` + first replies                                         |
| POST /api/posts/[id]/comments         | `{ body, parentId? }` → notifications: COMMENT to post owner; COMMENT_REPLY to parent author; MENTION parsing |
| GET /api/comments/[id]/replies        | Replies list                                                                                                  |
| PATCH /api/comments/[id]              | Author only: body                                                                                             |
| DELETE /api/comments/[id]             | Author or post owner                                                                                          |
| POST /api/comments/[id]/like · DELETE | Like/unlike comment                                                                                           |
| POST /api/comments/[id]/pin · DELETE  | Post owner only; one pinned comment per post                                                                  |

## Stories

| Method & Path                 | Description                                                       |
| ----------------------------- | ----------------------------------------------------------------- |
| POST /api/stories             | `{ mediaUrl, mediaType, caption? }` → expiresAt = now + 24h       |
| GET /api/stories/feed         | Active stories grouped by author (following + self), unseen first |
| POST /api/stories/[id]/view   | Mark viewed                                                       |
| GET /api/stories/[id]/viewers | Owner only                                                        |
| DELETE /api/stories/[id]      | Owner only                                                        |

## Conversations & Messages (REST = reads + management; sending = Socket.IO)

| Method & Path                                                   | Description                                                                                                                                          |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/conversations                                          | My chat list: conversation + other participants + last message + unread count + pinned/muted/archived flags. Query `?archived=true` for archived     |
| POST /api/conversations                                         | `{ userId }` → get-or-create 1-to-1 (403 if blocked / privacy FOLLOWERS and not a follower)                                                          |
| POST /api/conversations/group                                   | `{ name, memberIds[], photoUrl? }` → create group (creator = ADMIN)                                                                                  |
| GET /api/conversations/[id]                                     | Details + participants (member only)                                                                                                                 |
| PATCH /api/conversations/[id]                                   | Group: name/photo (admin); per-user: isMuted, isPinned, isArchived                                                                                   |
| POST /api/conversations/[id]/members                            | Group admin: add members                                                                                                                             |
| DELETE /api/conversations/[id]/members/[userId]                 | Admin removes member; or self = leave group                                                                                                          |
| POST /api/conversations/[id]/members/[userId]/promote · /demote | Admin only                                                                                                                                           |
| DELETE /api/conversations/[id]                                  | "Delete chat for me": sets clearedAt = now + deletes my DeletedMessage baseline (messages hidden for me only)                                        |
| GET /api/conversations/[id]/messages                            | History (cursor, newest first; client reverses). Respects clearedAt + my DeletedMessage rows. Includes replyTo summary, reactions, my read state     |
| GET /api/conversations/[id]/messages/search?q=                  | Search within chat                                                                                                                                   |
| POST /api/conversations/[id]/read                               | Mark read up to latest: sets lastReadAt, creates MessageRead rows (batched), socket server is notified via internal emit so senders see ticks update |

**MessageDTO:**

```json
{
  "id": "…",
  "conversationId": "…",
  "senderId": "…",
  "type": "TEXT",
  "body": "Assalam-o-Alaikum",
  "mediaUrl": null,
  "mediaName": null,
  "replyTo": { "id": "…", "body": "…", "senderName": "Ali" },
  "reactions": [{ "emoji": "❤️", "count": 2, "userIds": ["…"] }],
  "seenBy": ["userId1"],
  "isEdited": false,
  "deletedForEveryone": false,
  "clientTempId": "tmp-123",
  "createdAt": "2026-11-27T10:01:00Z"
}
```

## Calls

| Method & Path          | Description                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/calls         | My call history (as caller or callee), cursor; includes status, type, duration, other user                                                               |
| DELETE /api/calls/[id] | Remove entry from my history view (soft: store per-user hidden flag — implement as `hiddenForCaller/hiddenForCallee` booleans; add columns in migration) |

(Call signaling itself is Socket.IO — see `07-WEBRTC-CALLS.md`.)

## Notifications

| Method & Path                       | Description                             |
| ----------------------------------- | --------------------------------------- |
| GET /api/notifications              | My notifications (cursor), newest first |
| GET /api/notifications/unread-count | `{ "count": 3 }`                        |
| POST /api/notifications/read-all    | Mark all read                           |
| POST /api/notifications/[id]/read   | Mark one read                           |

## Uploads

Use UploadThing file router (or Cloudinary signed upload endpoint) with routes: `avatarUploader` (image, 5MB), `postMediaUploader` (image 10MB ×10 / video 100MB), `chatMediaUploader` (image/video/file 25MB, voice 5MB). The API only receives final URLs inside post/message payloads; validate URL host against the provider domain in every create endpoint.

## Reports

| Method & Path     | Description                                                                    |
| ----------------- | ------------------------------------------------------------------------------ |
| POST /api/reports | `{ targetType, targetId, reason, details? }` → stored only (no admin UI in v1) |

## Internal (socket server only)

### POST /internal/emit (on the SOCKET server, not Next.js)

Header: `x-internal-secret: <INTERNAL_API_SECRET>`. Body: `{ "room": "user:<id>", "event": "notification:new", "payload": {...} }`. Next.js API routes call this after creating notifications so online users receive them instantly.
