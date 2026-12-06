# 06 — Socket.IO Events Specification

Socket server: separate Node app (`socket-server/`), port from env `SOCKET_PORT` (default 4000). Client connects with the token from `GET /api/socket-token`:

```ts
io(SOCKET_URL, {
  auth: { token },
  transports: ["websocket"],
  autoConnect: true,
});
```

## Rooms

| Room                            | Who joins                                                        | Used for                                         |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------ |
| `user:{userId}`                 | The user (auto on connect)                                       | Notifications, incoming calls, cross-device sync |
| `conversation:{conversationId}` | All current participants (auto on connect; re-join on new group) | Messages, typing, reactions, receipts            |

## Presence

- On connect: socket server sets user online (in-memory map `userId → Set<socketId>`), updates `User.lastSeenAt` on disconnect, broadcasts to all users who share a conversation with them: `presence:update { userId, online: true }`.
- On disconnect (all sockets closed): broadcast `presence:update { userId, online: false, lastSeenAt }`.
- Client may emit `presence:query { userIds }` → callback returns `{ [userId]: { online, lastSeenAt } }`. Respect `showLastSeen=false` (return `lastSeenAt: null`).

## Chat Events

### Client → Server

| Event                          | Payload                                                                                                                       | Behavior                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `message:send`                 | `{ conversationId, clientTempId, type, body?, mediaUrl?, mediaName?, mediaSize?, mediaDuration?, replyToId?, sharedPostId? }` | Validate membership + block/privacy. Insert Message (store clientTempId). Ack via callback `{ ok, message: MessageDTO }`. Broadcast `message:new` to the conversation room (including sender's other devices, excluding the sending socket). Create notifications for offline/non-viewing members (throttle: only if they don't have the chat open — see `chat:open`). |
| `message:edit`                 | `{ messageId, body }`                                                                                                         | Sender only, ≤ 15 min. Update, broadcast `message:updated`.                                                                                                                                                                                                                                                                                                            |
| `message:delete`               | `{ messageId, scope: "me" \| "everyone" }`                                                                                    | "me" → DeletedMessage row, emit only to own devices (`message:deleted-for-me`). "everyone" → sender only, ≤ 1 hour: tombstone, broadcast `message:updated` with `deletedForEveryone: true`.                                                                                                                                                                            |
| `message:react`                | `{ messageId, emoji }`                                                                                                        | Toggle reaction. Broadcast `message:reaction { messageId, reactions: [...] }`.                                                                                                                                                                                                                                                                                         |
| `message:forward`              | `{ messageId, toConversationId }`                                                                                             | Creates a new message in target chat with `forwardedFromId` set; behaves like `message:send`.                                                                                                                                                                                                                                                                          |
| `typing:start` / `typing:stop` | `{ conversationId }`                                                                                                          | Broadcast to room (excluding sender): `typing:update { conversationId, userId, isTyping }`. Auto-stop after 3s without a new `typing:start`.                                                                                                                                                                                                                           |
| `chat:open` / `chat:close`     | `{ conversationId }`                                                                                                          | Tracks which chat the user is viewing (per socket). Used to suppress message notifications + auto-mark-read.                                                                                                                                                                                                                                                           |
| `message:read`                 | `{ conversationId, upToMessageId }`                                                                                           | Create MessageRead rows + update participant.lastReadAt. Broadcast `message:seen { conversationId, userId, upToMessageId }` so senders update ticks. Also update chat-list unread counts for the reader's own devices.                                                                                                                                                 |
| `conversation:join`            | `{ conversationId }`                                                                                                          | After being added to a group via REST, join the room live.                                                                                                                                                                                                                                                                                                             |

### Server → Client

| Event                | Payload                                                                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `message:new`        | `MessageDTO`                                                                                                                                                                              |
| `message:updated`    | `MessageDTO` (edits + tombstones)                                                                                                                                                         |
| `message:reaction`   | `{ messageId, reactions }`                                                                                                                                                                |
| `message:seen`       | `{ conversationId, userId, upToMessageId }`                                                                                                                                               |
| `message:delivered`  | `{ conversationId, messageIds }` — emitted to the sender when a recipient's socket receives `message:new` (recipient client auto-emits `message:ack-delivered { messageIds }` on receipt) |
| `typing:update`      | `{ conversationId, userId, name, isTyping }`                                                                                                                                              |
| `presence:update`    | `{ userId, online, lastSeenAt }`                                                                                                                                                          |
| `chatlist:update`    | `{ conversationId, lastMessage, unreadCount? }` — tells every device of every participant to refresh that chat-list row                                                                   |
| `notification:new`   | `NotificationDTO`                                                                                                                                                                         |
| `notification:count` | `{ count }`                                                                                                                                                                               |

### Message send flow (must implement exactly)

1. Client creates optimistic message with `clientTempId`, renders immediately with status **sending**.
2. Client emits `message:send` with ack callback.
3. Server persists, acks with the real MessageDTO (same `clientTempId`).
4. Client replaces the optimistic bubble (match by `clientTempId`), status becomes **sent**.
5. Recipient clients receive `message:new`, render it, and emit `message:ack-delivered`.
6. Server forwards `message:delivered` to sender → sender UI shows **double tick**.
7. When recipient opens/reads (via `chat:open` with unread messages, or scrolling to bottom) → `message:read` → `message:seen` → sender UI shows **seen** state (see UI doc for tick colors / "Seen" label + avatar in groups).
8. If send fails (no ack in 10s or error ack): bubble shows **failed** state with tap-to-retry. If client is offline, queue locally (localStorage/IndexedDB) and flush on reconnect in order.

### Error handling

Server acks errors as `{ ok: false, error: "NOT_A_MEMBER" | "BLOCKED" | "VALIDATION" | "RATE_LIMITED" }`. Rate limit: max 10 messages / 5 seconds / user (sliding window, in-memory).

## Notification Events

Notifications are created by (a) REST actions via `POST /internal/emit`, (b) socket server directly for messages/calls. Payload `NotificationDTO`:

```json
{
  "id": "…",
  "type": "NEW_MESSAGE",
  "actor": { "id": "…", "name": "…", "username": "…", "avatarUrl": "…" },
  "conversationId": "…",
  "messageId": "…",
  "message": "sent you a message",
  "isRead": false,
  "createdAt": "…"
}
```

## Reconnection Rules

- Client: `reconnection: true`, backoff 1s → max 10s.
- On reconnect: re-fetch (REST) the open conversation's messages since the last known message id, refresh chat list, re-emit `chat:open` for the open chat, re-query presence for visible users.
- Server keeps no message queue for offline users — MySQL is the source of truth; clients catch up via REST.
