# 08 — UI/UX Guidelines & Chat Behavior System

## 1. Design Language

- Clean, modern, Instagram/WhatsApp-inspired. Rounded corners (rounded-2xl cards, rounded-full avatars/buttons), soft shadows, generous spacing.
- **Colors (Tailwind config):** primary = violet-600 → fuchsia-500 gradient for brand accents (logo, story rings, send button); neutral base zinc. Support **light + dark mode** (class strategy, default = system).
- Font: Inter (or system). Base text 15px; chat text 15px; small meta text 12px zinc-500.
- Icons: lucide-react only. Touch targets ≥ 44px on mobile.

## 2. Layout & Responsive Rules

| Breakpoint | Layout |
|---|---|
| Mobile `<768px` | Top bar (logo + icons), **bottom navigation** (Home, Explore, Create, Messages w/ badge, Profile). Chat list and chat window are separate screens with back button. |
| Tablet `768–1024px` | Left slim sidebar (icons only) or bottom nav; chat shows list + window side by side from 900px up. |
| Desktop `>1024px` | Left sidebar (icons + labels, 240px), content max-w-[630px] feed centered; right suggestions column on home (≥1280px). Chat = 3-pane (list 360px + window + optional info). |

- Feed column max width 630px, centered, on all sizes.
- Modals on mobile become full-screen sheets sliding from bottom.
- Every page must work at 360×640 without horizontal scroll.

## 3. Navigation & Global Elements

- Unread message count badge on Messages nav item; unread notification dot/badge on Notifications.
- Global **incoming call overlay** and **story viewer** render above everything (z-index highest), mounted in the root layout.
- Toasts bottom-center on mobile, bottom-right on desktop.

## 4. Post Card Anatomy

Header (avatar, name, username · time, ⋯ menu) → media (carousel, double-tap to like with heart burst) → action row (like, comment, share, save right) → likes summary → caption (username bold + text, hashtags/mentions as links, "more" expansion) → "View all N comments" → add-comment input (desktop). Comment section opens as modal (desktop) / full screen (mobile).

## 5. ⭐ CHAT UI BEHAVIOR SYSTEM (implement exactly)

### 5.1 Message Bubbles
- **Mine:** right-aligned, primary gradient background, white text, rounded-2xl with a small tail corner (rounded-br-md).
- **Theirs:** left-aligned, zinc-100 (light) / zinc-800 (dark), dark text; in groups show sender avatar + colored sender name above the bubble for consecutive groups.
- **Grouping:** consecutive messages from the same sender within 5 minutes group together (avatar + timestamp only on the last of the group; tighter spacing inside a group).
- **Timestamp:** inside/under bubble in 11px muted; full date in the day separator.
- **Media messages:** image/video render inside the bubble frame (max 320px wide), caption below media inside same bubble. Voice note = play button + waveform bars + duration; playback speed toggle (1x/1.5x/2x) P2.
- **Reply/quote:** quoted block inside the bubble (sender name colored + 1-line truncated original), tap quote → scrolls to and highlights the original message.
- **Reactions:** pill overlapping the bubble's bottom corner showing emoji + count; tap pill → who reacted sheet.
- **Edited:** tiny "edited" label next to time. **Deleted-for-everyone:** italic muted tombstone "🚫 This message was deleted" (no bubble actions except delete-for-me).
- **System messages** (group created, member added, call logs): centered pill, zinc background, no avatar.

### 5.2 Message Status (ticks) — 1-to-1
| Status | Display |
|---|---|
| sending | 🕐 clock icon |
| sent | ✓ single zinc tick |
| delivered | ✓✓ double zinc ticks |
| seen | ✓✓ double **sky-500** ticks |
In **groups**: no ticks; instead message info sheet lists "Seen by / Delivered to" with avatars and times. Long-press/hover own message → "Info" opens that sheet (also in 1-to-1).

### 5.3 Interactions
- **Desktop:** hover a message → quick actions appear (reply, react 😊, ⋯ menu: copy, forward, edit, delete, info).
- **Mobile:** long-press → action sheet (react row on top + menu). **Swipe right on a message → reply** (with haptic-like visual feedback).
- **Composer:** auto-growing textarea (max 5 lines), emoji button (emoji picker), attach button (+): Photo/Video, File, Camera (mobile). When text present, attach hides and **Send** button appears; when empty, a **mic button** shows (hold/press to record voice note with timer + slide-to-cancel UI, release to send).
- **Enter** sends (desktop); Shift+Enter = newline. On mobile, Enter = newline, Send button sends.
- Link previews: render a simple card for the first URL in a message (client-side fetch via `/api/link-preview` proxy — P2; if skipped, links are just clickable).

### 5.4 Scrolling & History
- Opening a chat: scroll to the first unread message (unread divider there) or to bottom if none unread.
- Scrolling up loads older messages (cursor) **without losing scroll position** (prepend + height compensation).
- A floating **↓ button with unread count** appears when scrolled up and new messages arrive; tapping jumps to bottom. If the user is already at bottom, new messages auto-scroll smoothly.
- **Date separators** ("Today", "Yesterday", "12 Nov 2026") stick to the top while scrolling through that day.
- While the chat is open and visible, incoming messages are auto-marked read (`message:read`) — debounce 500ms.

### 5.5 Typing & Presence
- Typing indicator = animated 3-dot bubble at the bottom of the message list (and "typing…" in the header under the name). In groups: "Ali is typing…", "Ali and Sara are typing…", "3 people are typing…".
- Header shows: avatar, name, status line — "Active now" (green dot on avatar too) / "Active 5m ago" / "typing…". Respect the other user's `showLastSeen` privacy ("Active recently" fallback is NOT used — show nothing if hidden).
- Chat list rows: green dot if online; last message prefixed with "You: " if mine + my tick status icon for the last message if mine.

### 5.6 Chat List Behavior
- Sorted by `lastMessageAt` desc, pinned chats first (within their own group). Swipe (mobile) / hover menu: pin, mute (🔔 off icon shows), archive, delete.
- Unread rows: bold preview + primary-colored time + count badge. Muted chats show a grey badge (count without color).
- Search bar filters chats by name AND message content (server search P2; name filter client-side is P0).

### 5.7 Empty / Loading / Error States
- No chats: illustration + "Start a conversation" CTA.
- Loading history: skeleton bubbles alternating sides.
- Send failure: red ⚠ on the bubble, tap → Retry / Delete options.
- Reconnecting: slim top banner in chat window "Reconnecting…" (amber) / "Connected" flash (green, 1s).

## 6. Call UI (summary — details in 07-WEBRTC-CALLS.md)

Full-screen overlay, blurred avatar background for audio calls; video = remote stream full-bleed + self PiP top-right (mobile) / bottom-right (desktop). Controls in a bottom pill: mic, camera, speaker, flip, end (red, larger). All buttons ≥ 56px, with labels under icons on the incoming screen.

## 7. Stories UI

Avatar rings: gradient ring = unseen story, zinc ring = seen, "+" badge on own avatar. Viewer: full screen, top progress segments, tap right/left thirds to navigate, hold to pause, swipe down to close, reply input at bottom (sends to chat).

## 8. Accessibility & Polish

- All icon buttons have `aria-label`. Focus rings visible. Color contrast ≥ 4.5:1 for body text.
- Respect `prefers-reduced-motion` for non-essential animations.
- Image `alt` text = post caption excerpt / "User avatar".
