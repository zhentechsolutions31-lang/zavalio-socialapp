# 04 — Database Schema (Prisma + MySQL)

Complete Prisma schema. Copy into `prisma/schema.prisma`. Provider is **MySQL**. All IDs are CUIDs. All timestamps are UTC (`DateTime`).

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

// ───────────────────────────────────────── USERS

model User {
  id            String    @id @default(cuid())
  name          String
  username      String    @unique
  email         String    @unique
  passwordHash  String
  avatarUrl     String?   @db.Text
  coverUrl      String?   @db.Text
  bio           String?   @db.VarChar(150)
  website       String?   @db.VarChar(100)
  location      String?   @db.VarChar(100)
  dateOfBirth   DateTime? @db.Date
  gender        Gender?
  isPrivate     Boolean   @default(false)
  lastSeenAt    DateTime?
  showLastSeen  Boolean   @default(true)
  whoCanMessage MessagePrivacy @default(EVERYONE)
  isDeactivated Boolean   @default(false)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  posts         Post[]
  comments      Comment[]
  postLikes     PostLike[]
  commentLikes  CommentLike[]
  savedPosts    SavedPost[]
  stories       Story[]
  storyViews    StoryView[]

  following     Follow[]  @relation("Follower")
  followers     Follow[]  @relation("Following")
  followReqSent FollowRequest[] @relation("ReqSender")
  followReqRecv FollowRequest[] @relation("ReqReceiver")

  blocksMade    Block[]   @relation("Blocker")
  blocksGot     Block[]   @relation("Blocked")
  mutesMade     Mute[]    @relation("Muter")

  participants  ConversationParticipant[]
  messages      Message[]
  messageReactions MessageReaction[]
  messageReads  MessageRead[]
  deletedMessages DeletedMessage[]

  notificationsSent Notification[] @relation("NotifActor")
  notificationsRecv Notification[] @relation("NotifRecipient")

  callsMade     Call[]    @relation("Caller")
  callsReceived Call[]    @relation("Callee")

  reportsMade   Report[]  @relation("Reporter")

  @@index([username])
  @@index([name])
}

enum Gender { MALE FEMALE OTHER PREFER_NOT_TO_SAY }
enum MessagePrivacy { EVERYONE FOLLOWERS }

// ───────────────────────────────────────── SOCIAL GRAPH

model Follow {
  followerId  String
  followingId String
  follower    User @relation("Follower", fields: [followerId], references: [id], onDelete: Cascade)
  following   User @relation("Following", fields: [followingId], references: [id], onDelete: Cascade)
  createdAt   DateTime @default(now())
  @@id([followerId, followingId])
  @@index([followingId])
}

model FollowRequest {
  id         String @id @default(cuid())
  senderId   String
  receiverId String
  sender     User @relation("ReqSender", fields: [senderId], references: [id], onDelete: Cascade)
  receiver   User @relation("ReqReceiver", fields: [receiverId], references: [id], onDelete: Cascade)
  createdAt  DateTime @default(now())
  @@unique([senderId, receiverId])
}

model Block {
  blockerId String
  blockedId String
  blocker   User @relation("Blocker", fields: [blockerId], references: [id], onDelete: Cascade)
  blocked   User @relation("Blocked", fields: [blockedId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([blockerId, blockedId])
}

model Mute {
  muterId String
  mutedId String
  muter   User @relation("Muter", fields: [muterId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([muterId, mutedId])
}

// ───────────────────────────────────────── POSTS

model Post {
  id        String   @id @default(cuid())
  authorId  String
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  caption   String?  @db.Text
  location  String?  @db.VarChar(100)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  editedAt  DateTime?

  media     PostMedia[]
  likes     PostLike[]
  comments  Comment[]
  savedBy   SavedPost[]
  tags      PostTag[]
  sharedInMessages Message[]

  @@index([authorId, createdAt])
  @@index([createdAt])
}

model PostMedia {
  id       String    @id @default(cuid())
  postId   String
  post     Post      @relation(fields: [postId], references: [id], onDelete: Cascade)
  url      String    @db.Text
  type     MediaType
  width    Int?
  height   Int?
  duration Int?      // seconds, for video
  position Int       @default(0)
  @@index([postId])
}

enum MediaType { IMAGE VIDEO }

model PostTag {
  postId String
  userId String
  post   Post @relation(fields: [postId], references: [id], onDelete: Cascade)
  @@id([postId, userId])
}

model Hashtag {
  id    String @id @default(cuid())
  tag   String @unique   // lowercase, without '#'
  posts PostHashtag[]
}

model PostHashtag {
  postId    String
  hashtagId String
  post      Post    @relation(fields: [postId], references: [id], onDelete: Cascade)
  hashtag   Hashtag @relation(fields: [hashtagId], references: [id], onDelete: Cascade)
  @@id([postId, hashtagId])
  @@index([hashtagId])
}

model PostLike {
  postId String
  userId String
  post   Post @relation(fields: [postId], references: [id], onDelete: Cascade)
  user   User @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([postId, userId])
  @@index([userId])
}

model Comment {
  id        String   @id @default(cuid())
  postId    String
  authorId  String
  parentId  String?  // one level of replies only
  body      String   @db.Text
  isPinned  Boolean  @default(false)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  post      Post     @relation(fields: [postId], references: [id], onDelete: Cascade)
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  parent    Comment? @relation("CommentReplies", fields: [parentId], references: [id], onDelete: Cascade)
  replies   Comment[] @relation("CommentReplies")
  likes     CommentLike[]

  @@index([postId, createdAt])
  @@index([parentId])
}

model CommentLike {
  commentId String
  userId    String
  comment   Comment @relation(fields: [commentId], references: [id], onDelete: Cascade)
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([commentId, userId])
}

model SavedPost {
  postId String
  userId String
  post   Post @relation(fields: [postId], references: [id], onDelete: Cascade)
  user   User @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([postId, userId])
  @@index([userId, createdAt])
}

// ───────────────────────────────────────── STORIES

model Story {
  id        String    @id @default(cuid())
  authorId  String
  author    User      @relation(fields: [authorId], references: [id], onDelete: Cascade)
  mediaUrl  String    @db.Text
  mediaType MediaType
  caption   String?   @db.VarChar(200)
  createdAt DateTime  @default(now())
  expiresAt DateTime  // createdAt + 24h, set in code
  views     StoryView[]
  @@index([authorId, expiresAt])
  @@index([expiresAt])
}

model StoryView {
  storyId String
  userId  String
  story   Story @relation(fields: [storyId], references: [id], onDelete: Cascade)
  user    User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  viewedAt DateTime @default(now())
  @@id([storyId, userId])
}

// ───────────────────────────────────────── CHAT

model Conversation {
  id          String   @id @default(cuid())
  isGroup     Boolean  @default(false)
  name        String?  @db.VarChar(100)   // group name
  photoUrl    String?  @db.Text           // group photo
  createdById String?
  lastMessageAt DateTime?
  createdAt   DateTime @default(now())

  participants ConversationParticipant[]
  messages     Message[]
  calls        Call[]

  @@index([lastMessageAt])
}

model ConversationParticipant {
  conversationId String
  userId         String
  role           ParticipantRole @default(MEMBER)
  joinedAt       DateTime @default(now())
  leftAt         DateTime?
  lastReadAt     DateTime?       // for unread counts
  isMuted        Boolean  @default(false)
  isPinned       Boolean  @default(false)
  isArchived     Boolean  @default(false)
  clearedAt      DateTime?       // "clear history for me" watermark

  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  user           User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([conversationId, userId])
  @@index([userId])
}

enum ParticipantRole { ADMIN MEMBER }

model Message {
  id             String      @id @default(cuid())
  conversationId String
  senderId       String
  type           MessageType @default(TEXT)
  body           String?     @db.Text        // text / caption
  mediaUrl       String?     @db.Text        // image/video/file/voice
  mediaName      String?     @db.VarChar(255)
  mediaSize      Int?
  mediaDuration  Int?                        // voice/video seconds
  replyToId      String?
  forwardedFromId String?
  sharedPostId   String?
  clientTempId   String?                     // optimistic-UI reconciliation
  isEdited       Boolean     @default(false)
  editedAt       DateTime?
  deletedForEveryoneAt DateTime?             // tombstone when set
  createdAt      DateTime    @default(now())

  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender         User @relation(fields: [senderId], references: [id], onDelete: Cascade)
  replyTo        Message? @relation("MessageReplies", fields: [replyToId], references: [id], onDelete: SetNull)
  replies        Message[] @relation("MessageReplies")
  sharedPost     Post? @relation(fields: [sharedPostId], references: [id], onDelete: SetNull)
  reactions      MessageReaction[]
  reads          MessageRead[]
  deletedFor     DeletedMessage[]

  @@index([conversationId, createdAt])
  @@index([clientTempId])
}

enum MessageType { TEXT IMAGE VIDEO FILE VOICE POST_SHARE CALL_LOG SYSTEM }

model MessageReaction {
  messageId String
  userId    String
  emoji     String @db.VarChar(16)
  message   Message @relation(fields: [messageId], references: [id], onDelete: Cascade)
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  @@id([messageId, userId, emoji])
}

model MessageRead {
  messageId String
  userId    String    // who has seen it
  message   Message @relation(fields: [messageId], references: [id], onDelete: Cascade)
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  readAt    DateTime @default(now())
  @@id([messageId, userId])
  @@index([userId])
}

model DeletedMessage {  // "delete for me"
  messageId String
  userId    String
  message   Message @relation(fields: [messageId], references: [id], onDelete: Cascade)
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@id([messageId, userId])
}

// ───────────────────────────────────────── CALLS

model Call {
  id             String     @id @default(cuid())
  conversationId String
  callerId       String
  calleeId       String
  type           CallType
  status         CallStatus @default(RINGING)
  startedAt      DateTime?  // when accepted
  endedAt        DateTime?
  durationSec    Int?
  createdAt      DateTime   @default(now())

  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  caller         User @relation("Caller", fields: [callerId], references: [id], onDelete: Cascade)
  callee         User @relation("Callee", fields: [calleeId], references: [id], onDelete: Cascade)

  @@index([callerId, createdAt])
  @@index([calleeId, createdAt])
}

enum CallType { AUDIO VIDEO }
enum CallStatus { RINGING ONGOING ENDED DECLINED MISSED BUSY CANCELLED }

// ───────────────────────────────────────── NOTIFICATIONS & REPORTS

model Notification {
  id          String           @id @default(cuid())
  recipientId String
  actorId     String
  type        NotificationType
  postId      String?
  commentId   String?
  conversationId String?
  messageId   String?
  message     String?          @db.VarChar(255)
  isRead      Boolean          @default(false)
  createdAt   DateTime         @default(now())

  recipient   User @relation("NotifRecipient", fields: [recipientId], references: [id], onDelete: Cascade)
  actor       User @relation("NotifActor", fields: [actorId], references: [id], onDelete: Cascade)

  @@index([recipientId, isRead, createdAt])
  @@index([recipientId, conversationId, createdAt])
}

enum NotificationType {
  POST_LIKE COMMENT COMMENT_LIKE COMMENT_REPLY FOLLOW FOLLOW_REQUEST
  MENTION TAG MISSED_CALL STORY_REPLY NEW_MESSAGE
}

model Report {
  id         String @id @default(cuid())
  reporterId String
  targetType ReportTarget
  targetId   String
  reason     String @db.VarChar(100)
  details    String? @db.Text
  createdAt  DateTime @default(now())
  reporter   User @relation("Reporter", fields: [reporterId], references: [id], onDelete: Cascade)
  @@index([targetType, targetId])
}

enum ReportTarget { POST USER MESSAGE COMMENT }
```

## Table Notes

- **Feed query:** posts where `authorId IN (following + self)` ordered by `createdAt DESC`, cursor = last post id/time. Exclude authors blocked by or blocking the viewer, and muted authors.
- **Unread count:** messages in a conversation where `createdAt > participant.lastReadAt` and `senderId != viewer` and not in viewer's `DeletedMessage`.
- **Message visibility for a user:** `createdAt > participant.clearedAt` (if set) and not in `DeletedMessage`.
- **Delivered vs Seen:** a message is _delivered_ to a user when their socket received it (socket server marks nothing in DB — delivery is a socket-level ack); _seen_ is persisted via `MessageRead` rows + `participant.lastReadAt`. For 1-to-1 chats, seen = a `MessageRead` row exists from the other user. For groups, seen-by list = `MessageRead` rows.
- **Stories:** always filter `expiresAt > NOW()`; a nightly job may hard-delete expired stories.
- **Hashtags/mentions:** parse from caption on post create/update (`#tag`, `@username`), sync `PostHashtag` rows; mentions create `MENTION` notifications.
- **Soft delete:** posts/messages are hard-deleted except messages deleted-for-everyone, which become tombstones (`deletedForEveryoneAt` set, body/media nulled in code).

## Commands

```bash
npx prisma migrate dev --name init
npx prisma generate
npx prisma studio   # inspect data
```
