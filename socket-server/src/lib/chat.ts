import type { Prisma } from "@prisma/client";
import type { Server } from "socket.io";
import { prisma } from "./db";

export const chatUserSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  isPrivate: true,
  isDeactivated: true,
  whoCanMessage: true,
} satisfies Prisma.UserSelect;

export const messageInclude = {
  replyTo: {
    select: {
      id: true,
      body: true,
      createdAt: true,
      deletedForEveryoneAt: true,
      deletedFor: { select: { userId: true } },
      sender: { select: { name: true } },
    },
  },
  forwardedFrom: {
    select: {
      id: true,
      createdAt: true,
      deletedForEveryoneAt: true,
      deletedFor: { select: { userId: true } },
      sender: { select: { name: true } },
    },
  },
  sharedPost: {
    select: {
      id: true,
      caption: true,
      author: { select: chatUserSelect },
      media: {
        select: { url: true },
        orderBy: { position: "asc" },
        take: 1,
      },
    },
  },
  reactions: {
    select: { emoji: true, userId: true },
    orderBy: { createdAt: "asc" },
  },
  reads: { select: { userId: true } },
} satisfies Prisma.MessageInclude;

export type ChatMessage = Prisma.MessageGetPayload<{
  include: typeof messageInclude;
}>;

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  body: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  mediaDuration: number | null;
  replyTo: { id: string; body: string | null; senderName: string } | null;
  forwardedFrom: { id: string; senderName: string } | null;
  sharedPost: {
    id: string;
    caption: string | null;
    thumbnailUrl: string | null;
    author: {
      id: string;
      name: string;
      username: string;
      avatarUrl: string | null;
      isPrivate: boolean;
      followersCount: number;
      followingCount: number;
      postsCount: number;
    };
  } | null;
  reactions: { emoji: string; count: number; userIds: string[] }[];
  seenBy: string[];
  isEdited: boolean;
  deletedForEveryone: boolean;
  clientTempId: string | null;
  createdAt: string;
  editedAt: string | null;
}

export async function lockConversation(
  tx: Prisma.TransactionClient,
  conversationId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM \`Conversation\` WHERE id = ${conversationId} FOR UPDATE
  `;
}

export async function lockUserPair(
  tx: Prisma.TransactionClient,
  firstUserId: string,
  secondUserId: string,
): Promise<void> {
  const [first, second] =
    firstUserId < secondUserId
      ? [firstUserId, secondUserId]
      : [secondUserId, firstUserId];
  await tx.$queryRaw`
    SELECT id FROM \`User\`
    WHERE id IN (${first}, ${second})
    ORDER BY id
    FOR UPDATE
  `;
}

const conversationAccessInclude = {
  participants: {
    where: { leftAt: null },
    include: { user: { select: chatUserSelect } },
    orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
  },
} satisfies Prisma.ConversationInclude;

export type ConversationAccess = Prisma.ConversationGetPayload<{
  include: typeof conversationAccessInclude;
}>;

export async function getConversationAccessTx(
  tx: Prisma.TransactionClient,
  conversationId: string,
  userId: string,
): Promise<ConversationAccess | null> {
  const conversation = await tx.conversation.findUnique({
    where: { id: conversationId },
    include: conversationAccessInclude,
  });
  if (!conversation) return null;
  const participant = conversation.participants.find(
    (item) => item.userId === userId,
  );
  if (!participant || participant.user.isDeactivated) return null;
  return conversation;
}

export async function canSendToConversationTx(
  tx: Prisma.TransactionClient,
  conversation: ConversationAccess,
  senderId: string,
): Promise<boolean> {
  const recipients = conversation.participants.filter(
    (participant) => participant.userId !== senderId,
  );
  if (recipients.length === 0) return false;
  if (
    recipients.some(
      (participant) =>
        participant.user.isDeactivated || participant.userId === senderId,
    )
  ) {
    return false;
  }

  // A block must not be bypassed through a shared group conversation.
  for (const recipient of [...recipients].sort((a, b) =>
    a.userId.localeCompare(b.userId),
  )) {
    await lockUserPair(tx, senderId, recipient.userId);
    const block = await tx.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: recipient.userId },
          { blockerId: recipient.userId, blockedId: senderId },
        ],
      },
      select: { blockerId: true },
    });
    if (block) return false;
  }

  if (conversation.isGroup) return true;
  const recipient = recipients[0];
  if (recipient.user.whoCanMessage === "EVERYONE") return true;
  const follow = await tx.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId: senderId,
        followingId: recipient.userId,
      },
    },
    select: { followerId: true },
  });
  return Boolean(follow);
}

function isCloudinaryUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export interface MessagePayload {
  conversationId: string;
  clientTempId: string;
  type: string;
  body?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaDuration?: number;
  replyToId?: string;
  sharedPostId?: string;
}

export async function validateMessagePayloadTx(
  tx: Prisma.TransactionClient,
  conversationId: string,
  viewerId: string,
  payload: MessagePayload,
): Promise<string | null> {
  if (
    !payload.conversationId ||
    typeof payload.clientTempId !== "string" ||
    !payload.clientTempId ||
    payload.clientTempId.length > 100
  ) {
    return "VALIDATION";
  }
  if (
    !["TEXT", "IMAGE", "VIDEO", "FILE", "VOICE", "POST_SHARE"].includes(
      payload.type,
    )
  ) {
    return "VALIDATION";
  }
  if (payload.body !== undefined && typeof payload.body !== "string") {
    return "VALIDATION";
  }
  if (payload.body && payload.body.length > 5000) return "VALIDATION";
  if (payload.mediaName && payload.mediaName.length > 255) return "VALIDATION";
  if (
    (payload.type === "TEXT" || payload.type === "POST_SHARE") &&
    (payload.mediaUrl ||
      payload.mediaName ||
      payload.mediaSize !== undefined ||
      payload.mediaDuration !== undefined)
  ) {
    return "VALIDATION";
  }
  if (payload.type === "TEXT" && !payload.body?.trim()) return "VALIDATION";
  if (
    payload.mediaSize !== undefined &&
    (!Number.isInteger(payload.mediaSize) ||
      payload.mediaSize <= 0 ||
      payload.mediaSize > 25 * 1024 * 1024)
  ) {
    return "VALIDATION";
  }
  if (
    payload.mediaDuration !== undefined &&
    (!Number.isInteger(payload.mediaDuration) ||
      payload.mediaDuration <= 0 ||
      payload.mediaDuration > 3600)
  ) {
    return "VALIDATION";
  }
  if (payload.type === "VOICE" && (payload.mediaSize ?? 0) > 5 * 1024 * 1024) {
    return "VALIDATION";
  }
  if (payload.type !== "TEXT" && payload.type !== "POST_SHARE") {
    if (
      typeof payload.mediaUrl !== "string" ||
      !isCloudinaryUrl(payload.mediaUrl)
    ) {
      return "INVALID_MEDIA";
    }
  }
  if (
    (payload.type === "IMAGE" || payload.type === "VIDEO") &&
    !payload.mediaName
  ) {
    return "VALIDATION";
  }
  if (payload.replyToId) {
    const reply = await tx.message.findFirst({
      where: { id: payload.replyToId, conversationId },
      select: { id: true },
    });
    if (!reply) return "VALIDATION";
  }
  if (payload.sharedPostId && payload.type !== "POST_SHARE") {
    return "VALIDATION";
  }
  if (payload.type === "POST_SHARE") {
    if (!payload.sharedPostId) return "VALIDATION";
    const post = await tx.post.findUnique({
      where: { id: payload.sharedPostId },
      select: {
        authorId: true,
        author: { select: { isPrivate: true, isDeactivated: true } },
      },
    });
    if (!post || post.author.isDeactivated) return "VALIDATION";
    if (post.author.isPrivate && post.authorId !== viewerId) {
      const follow = await tx.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: post.authorId,
          },
        },
        select: { followerId: true },
      });
      if (!follow) return "VALIDATION";
    }
    const block = await tx.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: post.authorId },
          { blockerId: post.authorId, blockedId: viewerId },
        ],
      },
      select: { blockerId: true },
    });
    if (block) return "VALIDATION";
  }
  return null;
}

export interface MessageViewer {
  userId: string;
  clearedAt: Date | null;
}

function canViewReference(
  reference: {
    createdAt: Date;
    deletedForEveryoneAt: Date | null;
    deletedFor: { userId: string }[];
  },
  viewer?: MessageViewer,
): boolean {
  if (!viewer) return true;
  if (reference.deletedForEveryoneAt) return false;
  if (
    viewer.clearedAt &&
    reference.createdAt.getTime() <= viewer.clearedAt.getTime()
  ) {
    return false;
  }
  return !reference.deletedFor.some((item) => item.userId === viewer.userId);
}

export function serializeMessage(
  message: ChatMessage,
  viewer?: MessageViewer,
): MessageDTO {
  const grouped = new Map<string, string[]>();
  for (const reaction of message.reactions) {
    const users = grouped.get(reaction.emoji) ?? [];
    users.push(reaction.userId);
    grouped.set(reaction.emoji, users);
  }
  const shared = message.sharedPost;
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    type: message.type,
    body: message.body,
    mediaUrl: message.mediaUrl,
    mediaName: message.mediaName,
    mediaSize: message.mediaSize,
    mediaDuration: message.mediaDuration,
    replyTo: message.replyTo
      ? {
          id: message.replyTo.id,
          body: canViewReference(message.replyTo, viewer)
            ? message.replyTo.body
            : null,
          senderName: canViewReference(message.replyTo, viewer)
            ? message.replyTo.sender.name
            : "Original message unavailable",
        }
      : null,
    forwardedFrom:
      message.forwardedFrom && canViewReference(message.forwardedFrom, viewer)
        ? {
            id: message.forwardedFrom.id,
            senderName: message.forwardedFrom.sender.name,
          }
        : null,
    sharedPost: shared
      ? {
          id: shared.id,
          caption: shared.caption,
          thumbnailUrl: shared.media[0]?.url ?? null,
          author: {
            id: shared.author.id,
            name: shared.author.name,
            username: shared.author.username,
            avatarUrl: shared.author.avatarUrl,
            isPrivate: shared.author.isPrivate,
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
          },
        }
      : null,
    reactions: Array.from(grouped, ([emoji, userIds]) => ({
      emoji,
      count: userIds.length,
      userIds,
    })),
    seenBy: message.reads.map((read) => read.userId),
    isEdited: message.isEdited,
    deletedForEveryone: message.deletedForEveryoneAt !== null,
    clientTempId: message.clientTempId,
    createdAt: message.createdAt.toISOString(),
    editedAt: message.editedAt?.toISOString() ?? null,
  };
}

export async function toMessageDTO(
  message: { id: string },
  viewer?: MessageViewer,
): Promise<MessageDTO> {
  const full = await prisma.message.findUniqueOrThrow({
    where: { id: message.id },
    include: messageInclude,
  });
  return serializeMessage(full, viewer);
}

async function pruneConversationRoom(
  io: Server,
  conversationId: string,
  activeUserIds: Set<string>,
): Promise<void> {
  const room = io.sockets.adapter.rooms.get(`conversation:${conversationId}`);
  if (!room) return;
  for (const socketId of room) {
    const target = io.sockets.sockets.get(socketId);
    if (!target || !activeUserIds.has(target.data.userId as string)) {
      await target?.leave(`conversation:${conversationId}`);
    }
  }
}

export async function emitConversationEvent(
  io: Server,
  conversationId: string,
  event: string,
  payload: unknown,
): Promise<void> {
  const participants = await prisma.conversationParticipant.findMany({
    where: { conversationId, leftAt: null },
    select: { userId: true },
  });
  await pruneConversationRoom(
    io,
    conversationId,
    new Set(participants.map((participant) => participant.userId)),
  );
  io.to(`conversation:${conversationId}`).emit(event, payload);
}

export async function emitMessageToConversation(
  io: Server,
  conversationId: string,
  event: string,
  messageId: string,
  excludeSocketId?: string,
): Promise<MessageDTO | null> {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: messageInclude,
  });
  if (!message) return null;
  const participants = await prisma.conversationParticipant.findMany({
    where: { conversationId, leftAt: null },
    select: { userId: true, clearedAt: true },
  });
  await pruneConversationRoom(
    io,
    conversationId,
    new Set(participants.map((participant) => participant.userId)),
  );
  for (const participant of participants) {
    const dto = serializeMessage(message, participant);
    const recipientRoom = io.to(`user:${participant.userId}`);
    if (excludeSocketId) recipientRoom.except(excludeSocketId);
    recipientRoom.emit(event, dto);
  }
  return serializeMessage(message);
}

export async function getReactions(
  messageId: string,
): Promise<{ emoji: string; count: number; userIds: string[] }[]> {
  const rows = await prisma.messageReaction.findMany({
    where: { messageId },
    select: { emoji: true, userId: true },
  });
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const users = grouped.get(row.emoji) ?? [];
    users.push(row.userId);
    grouped.set(row.emoji, users);
  }
  return Array.from(grouped, ([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    userIds,
  }));
}

export async function emitChatListUpdates(
  io: Server,
  conversationId: string,
): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { participants: { where: { leftAt: null } } },
  });
  if (!conversation) return;
  await Promise.all(
    conversation.participants.map(async (participant) => {
      const visibility = {
        createdAt: { gt: participant.clearedAt ?? new Date(0) },
        deletedFor: { none: { userId: participant.userId } },
      };
      const [last, unreadCount] = await Promise.all([
        prisma.message.findFirst({
          where: { conversationId, ...visibility },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          include: messageInclude,
        }),
        prisma.message.count({
          where: {
            conversationId,
            ...visibility,
            senderId: { not: participant.userId },
            reads: { none: { userId: participant.userId } },
          },
        }),
      ]);
      io.to(`user:${participant.userId}`).emit("chatlist:update", {
        conversationId,
        lastMessage: last ? serializeMessage(last, participant) : null,
        unreadCount,
      });
    }),
  );
}

function messagePreview(message: {
  type: string;
  body: string | null;
  mediaName: string | null;
}): string {
  if (message.body?.trim()) {
    return message.body.replace(/\s+/g, " ").trim().slice(0, 255);
  }
  if (message.type === "IMAGE") return "Sent a photo";
  if (message.type === "VIDEO") return "Sent a video";
  if (message.type === "VOICE") return "Sent a voice note";
  if (message.type === "FILE") {
    return `Sent a file${message.mediaName ? `: ${message.mediaName}` : ""}`.slice(
      0,
      255,
    );
  }
  if (message.type === "POST_SHARE") return "Shared a post";
  return "Sent you a message";
}

export async function createMessageNotificationsTx(
  tx: Prisma.TransactionClient,
  message: {
    id: string;
    conversationId: string;
    senderId: string;
    type: string;
    body: string | null;
    mediaName: string | null;
  },
  recipients: { userId: string; isMuted: boolean }[],
  suppressedUserIds: Set<string>,
): Promise<string[]> {
  const ids: string[] = [];
  for (const recipient of [...recipients].sort((a, b) =>
    a.userId.localeCompare(b.userId),
  )) {
    if (
      recipient.userId === message.senderId ||
      recipient.isMuted ||
      suppressedUserIds.has(recipient.userId)
    ) {
      continue;
    }
    await lockUserPair(tx, message.senderId, recipient.userId);
    const [actor, target, block] = await Promise.all([
      tx.user.findUnique({
        where: { id: message.senderId },
        select: { isDeactivated: true },
      }),
      tx.user.findUnique({
        where: { id: recipient.userId },
        select: { isDeactivated: true, muteAllNotifications: true },
      }),
      tx.block.findFirst({
        where: {
          OR: [
            { blockerId: message.senderId, blockedId: recipient.userId },
            { blockerId: recipient.userId, blockedId: message.senderId },
          ],
        },
        select: { blockerId: true },
      }),
    ]);
    if (
      block ||
      !actor ||
      !target ||
      actor.isDeactivated ||
      target.isDeactivated ||
      target.muteAllNotifications
    ) {
      continue;
    }
    const notification = await tx.notification.create({
      data: {
        recipientId: recipient.userId,
        actorId: message.senderId,
        type: "NEW_MESSAGE",
        conversationId: message.conversationId,
        messageId: message.id,
        message: messagePreview(message),
      },
      select: { id: true },
    });
    ids.push(notification.id);
  }
  return ids;
}
