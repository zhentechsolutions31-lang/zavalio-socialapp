import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import type {
  NotificationDTO,
  NotificationPostPreview,
  NotificationType,
} from "@/src/types";

/**
 * Notifications whose actor is still visible to the recipient: the actor must
 * not be deactivated and neither side may have blocked the other. Mirrors the
 * filter the socket server applies to its unread count.
 */
export const notificationVisibilityWhere = (viewerId: string) =>
  ({
    recipientId: viewerId,
    actor: {
      isDeactivated: false,
      blocksMade: { none: { blockedId: viewerId } },
      blocksGot: { none: { blockerId: viewerId } },
    },
  }) satisfies Prisma.NotificationWhereInput;

export const notificationInclude = {
  actor: {
    select: { id: true, name: true, username: true, avatarUrl: true },
  },
} satisfies Prisma.NotificationInclude;

type NotificationRow = Prisma.NotificationGetPayload<{
  include: typeof notificationInclude;
}>;

export function serializeNotification(
  notification: NotificationRow,
  extras: {
    postPreview?: NotificationPostPreview | null;
    isFollowingActor?: boolean;
  } = {},
): NotificationDTO {
  return {
    id: notification.id,
    type: notification.type as NotificationType,
    actor: notification.actor,
    postId: notification.postId,
    commentId: notification.commentId,
    conversationId: notification.conversationId,
    messageId: notification.messageId,
    message: notification.message,
    isRead: notification.isRead,
    createdAt: notification.createdAt.toISOString(),
    postPreview: extras.postPreview ?? null,
    ...(extras.isFollowingActor !== undefined
      ? { isFollowingActor: extras.isFollowingActor }
      : {}),
  };
}

/** First media for each of the referenced posts, keyed by postId. */
export async function loadPostPreviews(
  postIds: string[],
): Promise<Map<string, NotificationPostPreview>> {
  const unique = [...new Set(postIds)];
  if (unique.length === 0) return new Map();
  const posts = await prisma.post.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      media: {
        orderBy: { position: "asc" },
        take: 1,
        select: { url: true, type: true },
      },
    },
  });
  const map = new Map<string, NotificationPostPreview>();
  for (const post of posts) {
    const first = post.media[0];
    if (first) {
      map.set(post.id, {
        mediaUrl: first.url,
        mediaType: first.type as NotificationPostPreview["mediaType"],
      });
    }
  }
  return map;
}

/** Actor ids (among the given candidates) that the viewer already follows. */
export async function loadFollowingActorIds(
  viewerId: string,
  actorIds: string[],
): Promise<Set<string>> {
  const unique = [...new Set(actorIds)];
  if (unique.length === 0) return new Set();
  const follows = await prisma.follow.findMany({
    where: { followerId: viewerId, followingId: { in: unique } },
    select: { followingId: true },
  });
  return new Set(follows.map((follow) => follow.followingId));
}
