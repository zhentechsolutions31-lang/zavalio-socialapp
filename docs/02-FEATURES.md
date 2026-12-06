# 02 — Complete Feature List

Every feature the app must have. ✅ = v1 required. Priority: **P0** must-have, **P1** should-have, **P2** nice-to-have (build only if phase time remains).

## A. Authentication & Account

| # | Feature | Priority |
|---|---|---|
| A1 | Signup: name, username, email, password → auto login. **No email verification.** | P0 |
| A2 | Login with email OR username + password | P0 |
| A3 | Logout (all devices option in settings) | P0 |
| A4 | Username/email uniqueness validation with inline errors | P0 |
| A5 | Show/hide password, password strength meter | P1 |
| A6 | Change password (requires current password) | P1 |
| A7 | Deactivate / delete account (soft delete, 30-day restore flag) | P2 |
| A8 | Session persistence (30 days), protected routes redirect to /login | P0 |

## B. Profile

| # | Feature | Priority |
|---|---|---|
| B1 | Profile page: avatar, cover, name, username, bio, website, location, joined date | P0 |
| B2 | Edit profile (all fields above + DOB, gender) | P0 |
| B3 | Avatar/cover upload with crop preview | P1 |
| B4 | Post / follower / following counts | P0 |
| B5 | Profile tabs: Posts, Media, Saved (own only), Liked (own only) | P1 |
| B6 | Public/private account toggle | P1 |
| B7 | Follow button states: Follow / Following / Requested | P0 |
| B8 | QR-code / copy-link to profile | P2 |

## C. Posts & Feed

| # | Feature | Priority |
|---|---|---|
| C1 | Create post: text (up to 2,200 chars), up to 10 images, or 1 video (≤ 100MB) | P0 |
| C2 | Home feed (following + own posts, reverse chronological, cursor pagination, infinite scroll) | P0 |
| C3 | Explore feed (public posts, ranked by likes+recency) | P1 |
| C4 | Like/unlike post (double-tap to like on image, heart animation) | P0 |
| C5 | Comments: add, reply (1 level nesting), like comment, delete own, pin comment (post owner) | P0 |
| C6 | Share/repost to own profile; share post into a chat | P1 |
| C7 | Save/bookmark posts; Saved collection page | P1 |
| C8 | Hashtags (auto-linked, hashtag page) and @mentions (auto-linked, triggers notification) | P1 |
| C9 | Tag users in a post | P2 |
| C10 | Edit post (caption only), delete post | P0 |
| C11 | Post menu: copy link, report, hide, mute author, block author | P1 |
| C12 | Image carousel with indicators; video player with mute toggle, autoplay in view (muted) | P1 |
| C13 | "Liked by X and N others" summary; likers list modal | P1 |

## D. Social Graph

| # | Feature | Priority |
|---|---|---|
| D1 | Follow/unfollow (public accounts instant; private → request flow) | P0 |
| D2 | Follow requests page (accept/decline) | P1 |
| D3 | Followers / following lists with search-in-list and follow-back buttons | P0 |
| D4 | User search (name + username), recent searches | P0 |
| D5 | Suggested users (mutual followers based, dismissible) | P1 |
| D6 | Block (removes follows both ways, hides content, blocks chat) / unblock list | P1 |
| D7 | Mute user (hide their posts/stories without unfollowing) | P2 |

## E. Chat — Direct & Group Messaging (Socket.IO)

| # | Feature | Priority |
|---|---|---|
| E1 | Chat list: avatar, name, last message preview, time, unread badge, online dot, pinned chats first | P0 |
| E2 | 1-to-1 chat; create group chat (name, photo, up to 50 members, admin roles) | P0 |
| E3 | Send: text, emoji, images, video, files (≤ 25MB), voice notes (record in browser), post shares | P0 (voice P1) |
| E4 | Message states: sending (clock), sent (single tick), delivered (double tick), seen (colored double tick / avatar) | P0 |
| E5 | Typing indicator ("typing…", group: "Ali is typing…") | P0 |
| E6 | Online presence + last seen ("Active now", "Active 5m ago"), privacy toggle for last seen | P0 |
| E7 | Reply/quote a message; swipe-to-reply on mobile | P1 |
| E8 | Emoji reactions on messages (long-press / hover) | P1 |
| E9 | Edit message (≤ 15 min, "edited" label); delete for me; delete for everyone (≤ 1 hour, tombstone "This message was deleted") | P1 |
| E10 | Forward message to another chat | P2 |
| E11 | Pin one message per chat; chat search (messages in this chat) | P2 |
| E12 | Mute chat, archive chat, delete chat (for me), clear history (for me) | P1 |
| E13 | Unread divider ("3 unread messages"), date separators, sticky date header | P1 |
| E14 | Group management: add/remove members, promote/demote admin, leave group, group info page | P1 |
| E15 | Offline queue: messages composed offline send automatically on reconnect | P1 |
| E16 | Message notifications suppressed for the currently open chat | P0 |

## F. Audio & Video Calls (WebRTC)

| # | Feature | Priority |
|---|---|---|
| F1 | 1-to-1 audio call and video call from chat header and profile | P0 |
| F2 | Incoming call full-screen UI: caller avatar/name, ringtone, Accept / Decline | P0 |
| F3 | In-call controls: mute mic, video on/off, speaker/earpiece toggle, flip camera, end call | P0 |
| F4 | Call states UI: calling…, ringing…, connecting…, timer during call, reconnecting… | P0 |
| F5 | Missed/declined/ended call system message inside chat (with duration for completed) | P0 |
| F6 | Calls tab: history list with incoming/outgoing/missed icons and call-back button | P1 |
| F7 | Busy handling: if callee is in another call, caller sees "Busy" and a missed-call entry is created | P1 |
| F8 | Picture-in-picture local video (small floating self-view, draggable on desktop) | P1 |
| F9 | Call only over HTTPS/WSS in production; STUN default, TURN configurable via env | P0 |

## G. Notifications

| # | Feature | Priority |
|---|---|---|
| G1 | Real-time push via socket + persistent list page | P0 |
| G2 | Types: like, comment, comment-like, reply, follow, follow-request, mention, tag, missed call | P0 |
| G3 | Unread badge on nav; mark all read on opening page | P0 |
| G4 | Grouped display ("Ali and 5 others liked your post") | P2 |

## H. Stories

| # | Feature | Priority |
|---|---|---|
| H1 | Create story: photo/video + optional caption, expires in 24h (cron/DB filter) | P1 |
| H2 | Story ring on avatars, full-screen viewer with progress bars, tap to next/prev | P1 |
| H3 | Viewers list (owner only); reply to story → starts/continues chat | P1 |

## I. Search & Discovery

| # | Feature | Priority |
|---|---|---|
| I1 | Global search: users, hashtags; top results mixed | P0 |
| I2 | Explore page grid of public media posts | P1 |

## J. Settings & Safety

| # | Feature | Priority |
|---|---|---|
| J1 | Settings pages: account, privacy (account private, last-seen visibility, who can message me: everyone/followers), notifications mute, blocked users, change password | P1 |
| J2 | Report post/user/message (reason list) — stored for admin review (no admin panel in v1; DB records only) | P2 |
| J3 | Dark mode toggle (system default) | P1 |

## K. Global / UX

| # | Feature | Priority |
|---|---|---|
| K1 | Fully responsive: mobile bottom nav, desktop sidebar | P0 |
| K2 | Skeleton loaders for feed, chat list, profile | P1 |
| K3 | Toast notifications for actions (copied, saved, deleted…) | P1 |
| K4 | Empty states with helpful CTAs everywhere | P1 |
| K5 | Error pages (404, error boundary) in app style | P1 |
