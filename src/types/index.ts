// Shared TypeScript types used across the Next.js app and referenced by the
// socket server via its own copy. Keep this file free of any server-only imports.

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

// ─── Users ───────────────────────────────────────────────────────────────────

export interface UserDTO {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  coverUrl?: string | null;
  bio?: string | null;
  website?: string | null;
  location?: string | null;
  isPrivate: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowedByMe?: boolean;
  isFollowingMe?: boolean;
  hasPendingRequest?: boolean;
  isMutedByMe?: boolean;
  isBlocked?: boolean;
  isBlockedByMe?: boolean;
  createdAt?: string;
}

export interface FollowRequestDTO extends UserDTO {
  requestId: string;
  requestedAt: string;
}

export interface SuggestedUserDTO extends UserDTO {
  mutualCount: number;
}

export interface HashtagResultDTO {
  tag: string;
  postsCount: number;
}

// ─── Posts ───────────────────────────────────────────────────────────────────

export type MediaType = "IMAGE" | "VIDEO";

export interface PostMediaDTO {
  id: string;
  url: string;
  type: MediaType;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  position: number;
}

export interface PostDTO {
  id: string;
  author: UserDTO;
  caption: string | null;
  location: string | null;
  media: PostMediaDTO[];
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  createdAt: string;
  editedAt: string | null;
}

export interface CommentDTO {
  id: string;
  author: UserDTO;
  body: string;
  isPinned: boolean;
  repliesCount: number;
  likesCount: number;
  likedByMe: boolean;
  parentId: string | null;
  createdAt: string;
}

// ─── Conversations & Messages ─────────────────────────────────────────────────

export type MessageType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "FILE"
  | "VOICE"
  | "POST_SHARE"
  | "CALL_LOG"
  | "SYSTEM";

export type SendableMessageType = Exclude<MessageType, "SYSTEM" | "CALL_LOG">;

export interface MessageReactionDTO {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface SharedPostPreview {
  id: string;
  caption: string | null;
  thumbnailUrl: string | null;
  author: Pick<UserDTO, "id" | "name" | "username" | "avatarUrl">;
}

export type MessageDeliveryStatus =
  "sending" | "sent" | "delivered" | "seen" | "failed";

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  body: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  mediaDuration: number | null;
  replyTo: { id: string; body: string | null; senderName: string } | null;
  forwardedFrom: { id: string; senderName: string } | null;
  sharedPost: SharedPostPreview | null;
  reactions: MessageReactionDTO[];
  seenBy: string[];
  deliveredTo?: string[];
  isEdited: boolean;
  deletedForEveryone: boolean;
  clientTempId: string | null;
  createdAt: string;
  editedAt: string | null;
  deliveryStatus?: MessageDeliveryStatus;
}

export interface ConversationParticipantDTO {
  userId: string;
  user: UserDTO;
  role: "ADMIN" | "MEMBER";
  joinedAt: string;
  leftAt: string | null;
  isMuted: boolean;
  isPinned: boolean;
  isArchived: boolean;
  lastReadAt: string | null;
}

export interface ConversationDTO {
  id: string;
  isGroup: boolean;
  name: string | null;
  photoUrl: string | null;
  participants: ConversationParticipantDTO[];
  lastMessage: MessageDTO | null;
  unreadCount: number;
  lastMessageAt: string | null;
  createdAt: string;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType =
  | "POST_LIKE"
  | "COMMENT"
  | "COMMENT_LIKE"
  | "COMMENT_REPLY"
  | "FOLLOW"
  | "FOLLOW_REQUEST"
  | "MENTION"
  | "TAG"
  | "MISSED_CALL"
  | "STORY_REPLY"
  | "NEW_MESSAGE";

export interface NotificationPostPreview {
  mediaUrl: string;
  mediaType: MediaType;
}

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  actor: Pick<UserDTO, "id" | "name" | "username" | "avatarUrl">;
  postId?: string | null;
  commentId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  message: string | null;
  isRead: boolean;
  createdAt: string;
  /** First media of the referenced post, for the row thumbnail. */
  postPreview?: NotificationPostPreview | null;
  /** FOLLOW rows: whether the viewer already follows the actor back. */
  isFollowingActor?: boolean;
}

// ─── Calls ────────────────────────────────────────────────────────────────────

export type CallType = "AUDIO" | "VIDEO";
export type CallStatus =
  | "RINGING"
  | "ONGOING"
  | "ENDED"
  | "DECLINED"
  | "MISSED"
  | "BUSY"
  | "CANCELLED";

export interface CallDTO {
  id: string;
  conversationId: string;
  caller: UserDTO;
  callee: UserDTO;
  type: CallType;
  status: CallStatus;
  startedAt: string | null;
  endedAt: string | null;
  durationSec: number | null;
  createdAt: string;
}

// ─── Socket event payloads ────────────────────────────────────────────────────

export interface SocketTokenResponse {
  token: string;
  socketUrl: string;
}

export interface PresencePayload {
  userId: string;
  online: boolean;
  lastSeenAt: string | null;
}

export interface TypingUpdatePayload {
  conversationId: string;
  userId: string;
  name: string;
  isTyping: boolean;
}

export interface MessageSeenPayload {
  conversationId: string;
  userId: string;
  upToMessageId: string;
}

export interface MessageDeliveredPayload {
  conversationId: string;
  messageIds: string[];
}

export interface ChatListUpdatePayload {
  conversationId: string;
  lastMessage: MessageDTO | null;
  unreadCount?: number;
}

export interface CallInitiatePayload {
  callId: string;
  conversationId: string;
  type: CallType;
  caller: UserDTO;
}

export interface CallSignalPayload {
  callId: string;
  sdp?: RTCSessionDescriptionInit;
}

export interface IceCandidatePayload {
  callId: string;
  candidate: RTCIceCandidateInit;
}

export interface CallMediaTogglePayload {
  callId: string;
  micOn: boolean;
  camOn: boolean;
}

// ─── Stories ─────────────────────────────────────────────────────────────────

export interface StoryDTO {
  id: string;
  author: UserDTO;
  mediaUrl: string;
  mediaType: MediaType;
  caption: string | null;
  createdAt: string;
  expiresAt: string;
  viewsCount?: number;
  viewedByMe?: boolean;
}

export interface StoryFeedItem {
  author: UserDTO;
  stories: StoryDTO[];
  hasUnseen: boolean;
}

export interface StoryViewerDTO {
  user: Pick<UserDTO, "id" | "name" | "username" | "avatarUrl">;
  viewedAt: string;
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}
