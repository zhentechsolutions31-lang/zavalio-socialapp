import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";
import { findViewablePost } from "@/src/lib/post-access";
import { emitSocketEvent } from "@/src/lib/realtime";
import type {
  ConversationDTO,
  ConversationParticipantDTO,
  MessageDTO,
  MessageType,
  UserDTO,
} from "@/src/types";

export const chatUserSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  isPrivate: true,
  isDeactivated: true,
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

const activeParticipantInclude = {
  where: { leftAt: null },
  include: { user: { select: chatUserSelect } },
  orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
} satisfies Prisma.ConversationParticipantFindManyArgs;

export const conversationInclude = {
  participants: activeParticipantInclude,
} satisfies Prisma.ConversationInclude;

export type ChatConversation = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;

export type ChatParticipant = Prisma.ConversationParticipantGetPayload<{
  include: { user: { select: typeof chatUserSelect } };
}>;

export async function lockConversation(
  tx: Prisma.TransactionClient,
  conversationId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM \`Conversation\` WHERE id = ${conversationId} FOR UPDATE
  `;
}

export interface MembershipAccess {
  participant: ChatParticipant;
  conversationId: string;
  isGroup: boolean;
}

export async function findMembership(
  conversationId: string,
  userId: string,
): Promise<MembershipAccess | null> {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { user: { select: chatUserSelect } },
  });
  if (!participant || participant.leftAt || participant.user.isDeactivated) {
    return null;
  }
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { isGroup: true },
  });
  if (!conversation) return null;
  return { participant, conversationId, isGroup: conversation.isGroup };
}

/** Check the recipient's messaging preference as well as blocks and deactivation. */
export async function canMessageUserTx(
  tx: Prisma.TransactionClient,
  senderId: string,
  recipientId: string,
): Promise<boolean> {
  if (senderId === recipientId) return true;
  const [sender, recipient, block, follow] = await Promise.all([
    tx.user.findUnique({
      where: { id: senderId },
      select: { isDeactivated: true },
    }),
    tx.user.findUnique({
      where: { id: recipientId },
      select: { isDeactivated: true, whoCanMessage: true },
    }),
    tx.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: recipientId },
          { blockerId: recipientId, blockedId: senderId },
        ],
      },
      select: { blockerId: true },
    }),
    tx.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: senderId,
          followingId: recipientId,
        },
      },
      select: { followerId: true },
    }),
  ]);
  if (
    !sender ||
    !recipient ||
    sender.isDeactivated ||
    recipient.isDeactivated ||
    block
  ) {
    return false;
  }
  return recipient.whoCanMessage === "EVERYONE" || Boolean(follow);
}

export async function canMessageUser(
  senderId: string,
  recipientId: string,
): Promise<boolean> {
  return prisma.$transaction((tx) =>
    canMessageUserTx(tx, senderId, recipientId),
  );
}

export async function canSendToConversation(
  conversationId: string,
  senderId: string,
): Promise<"OK" | "NOT_A_MEMBER" | "BLOCKED"> {
  const membership = await findMembership(conversationId, senderId);
  if (!membership) return "NOT_A_MEMBER";
  if (membership.isGroup) return "OK";

  const other = await prisma.conversationParticipant.findFirst({
    where: {
      conversationId,
      userId: { not: senderId },
      leftAt: null,
    },
    select: { userId: true },
  });
  if (!other) return "NOT_A_MEMBER";
  return (await canMessageUser(senderId, other.userId)) ? "OK" : "BLOCKED";
}

export function visibleMessageWhere(participant: {
  userId: string;
  clearedAt: Date | null;
}): Prisma.MessageWhereInput {
  return {
    createdAt: { gt: participant.clearedAt ?? new Date(0) },
    deletedFor: { none: { userId: participant.userId } },
  };
}

export function unreadMessageWhere(participant: {
  userId: string;
  clearedAt: Date | null;
}): Prisma.MessageWhereInput {
  return {
    ...visibleMessageWhere(participant),
    senderId: { not: participant.userId },
    reads: { none: { userId: participant.userId } },
  };
}

export function serializeChatUser(
  user: Prisma.UserGetPayload<{ select: typeof chatUserSelect }>,
): UserDTO {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl,
    isPrivate: user.isPrivate,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
  };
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
  const media = message.sharedPost?.media[0];
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    type: message.type as MessageType,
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
    sharedPost:
      message.sharedPost && message.sharedPost.author
        ? {
            id: message.sharedPost.id,
            caption: message.sharedPost.caption,
            thumbnailUrl: media?.url ?? null,
            author: serializeChatUser(message.sharedPost.author),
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

export function serializeParticipants(
  conversation: Pick<ChatConversation, "participants">,
  viewerId: string,
): ConversationParticipantDTO[] {
  return conversation.participants.map((participant) => ({
    userId: participant.userId,
    user: serializeChatUser(participant.user),
    role: participant.role,
    joinedAt: participant.joinedAt.toISOString(),
    leftAt: participant.leftAt?.toISOString() ?? null,
    isMuted: participant.userId === viewerId && participant.isMuted,
    isPinned: participant.userId === viewerId && participant.isPinned,
    isArchived: participant.userId === viewerId && participant.isArchived,
    lastReadAt:
      participant.userId === viewerId
        ? (participant.lastReadAt?.toISOString() ?? null)
        : null,
  }));
}

export async function getLastVisibleMessage(
  conversationId: string,
  participant: { userId: string; clearedAt: Date | null },
): Promise<MessageDTO | null> {
  const message = await prisma.message.findFirst({
    where: { conversationId, ...visibleMessageWhere(participant) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: messageInclude,
  });
  return message ? serializeMessage(message, participant) : null;
}

export async function serializeConversation(
  conversation: ChatConversation,
  viewerId: string,
): Promise<ConversationDTO> {
  const own = conversation.participants.find(
    (participant) => participant.userId === viewerId,
  );
  const unreadCount = own
    ? await prisma.message.count({
        where: {
          conversationId: conversation.id,
          ...unreadMessageWhere(own),
        },
      })
    : 0;
  const lastMessage = await getLastVisibleMessage(conversation.id, {
    userId: viewerId,
    clearedAt:
      conversation.participants.find(
        (participant) => participant.userId === viewerId,
      )?.clearedAt ?? null,
  });
  return {
    id: conversation.id,
    isGroup: conversation.isGroup,
    name: conversation.name,
    photoUrl: conversation.photoUrl,
    participants: serializeParticipants(conversation, viewerId),
    lastMessage,
    unreadCount,
    lastMessageAt:
      lastMessage?.createdAt ??
      conversation.lastMessageAt?.toISOString() ??
      null,
    createdAt: conversation.createdAt.toISOString(),
  };
}

export async function emitConversationUpdate(
  conversationId: string,
): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: conversationInclude,
  });
  if (!conversation) return;
  await Promise.all(
    conversation.participants.map(async (participant) => {
      const dto = await serializeConversation(conversation, participant.userId);
      emitSocketEvent(
        `user:${participant.userId}`,
        "conversation:updated",
        dto,
      );
    }),
  );
}

export interface MessagePayloadRules {
  type: MessageType;
  body?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaDuration?: number;
  replyToId?: string;
  sharedPostId?: string;
}

/** Validate attachment provenance and type-specific payload rules before persisting. */
export async function validateMessagePayload(
  conversationId: string,
  viewerId: string,
  payload: MessagePayloadRules,
): Promise<string | null> {
  if (payload.type !== "TEXT" && payload.type !== "POST_SHARE") {
    if (!payload.mediaUrl || !isCloudinaryUrl(payload.mediaUrl)) {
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
    const reply = await prisma.message.findFirst({
      where: { id: payload.replyToId, conversationId },
      select: { id: true },
    });
    if (!reply) return "VALIDATION";
  }
  if (payload.sharedPostId) {
    if (payload.type !== "POST_SHARE") return "VALIDATION";
    const post = await findViewablePost(payload.sharedPostId, viewerId);
    if (!post) return "VALIDATION";
  }
  return null;
}
