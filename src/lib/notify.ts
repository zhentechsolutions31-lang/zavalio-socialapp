import "server-only";
import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { lockUserPair } from "@/src/lib/social";

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET;

export interface NotifyInput {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  postId?: string | null;
  commentId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  message?: string | null;
}

/**
 * Persist a notification inside a caller-owned transaction. The pair lock is
 * shared with follow/block mutations, so the notification cannot be created
 * after a concurrent cancel, decline, or block has removed its source state.
 */
export async function createNotification(
  tx: Prisma.TransactionClient,
  input: NotifyInput,
): Promise<{ id: string } | null> {
  if (input.recipientId === input.actorId) return null;

  await lockUserPair(tx, input.actorId, input.recipientId);
  const [actor, recipient, block] = await Promise.all([
    tx.user.findUnique({
      where: { id: input.actorId },
      select: { isDeactivated: true },
    }),
    tx.user.findUnique({
      where: { id: input.recipientId },
      select: { isDeactivated: true, muteAllNotifications: true },
    }),
    tx.block.findFirst({
      where: {
        OR: [
          { blockerId: input.actorId, blockedId: input.recipientId },
          { blockerId: input.recipientId, blockedId: input.actorId },
        ],
      },
      select: { blockerId: true },
    }),
  ]);
  if (
    block ||
    !actor ||
    !recipient ||
    actor.isDeactivated ||
    recipient.isDeactivated
  ) {
    return null;
  }

  // Respect the recipient's "mute all message notifications" toggle.
  if (input.type === "NEW_MESSAGE" && recipient.muteAllNotifications) {
    return null;
  }

  return tx.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId,
      type: input.type,
      postId: input.postId ?? null,
      commentId: input.commentId ?? null,
      conversationId: input.conversationId ?? null,
      messageId: input.messageId ?? null,
      message: input.message ?? null,
    },
    select: { id: true },
  });
}

/** Queue the real-time emit only after the notification transaction commits. */
export function emitNotification(
  recipientId: string,
  notificationId: string,
): void {
  if (!INTERNAL_API_SECRET) {
    console.warn(
      "[notify] INTERNAL_API_SECRET is not set — skipping real-time notification emit",
    );
    return;
  }
  void fetch(`${SOCKET_URL}/internal/emit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_API_SECRET,
    },
    body: JSON.stringify({
      room: `user:${recipientId}`,
      event: "notification:new",
      payload: { notificationId },
    }),
  }).catch(() => {
    // Socket server offline — the notification is still persisted.
  });
}

/**
 * Create a Notification row and push it to the recipient in real time.
 * No-ops for self-notifications, unavailable users, and blocked pairs.
 * Used by notification sources that do not already own a transaction.
 */
export async function notify(input: NotifyInput) {
  const notification = await prisma.$transaction((tx) =>
    createNotification(tx, input),
  );
  if (notification) {
    emitNotification(input.recipientId, notification.id);
  }
  return notification;
}

/** Notify many recipients with the same payload (dedupes and skips self). */
export async function notifyMany(
  recipientIds: string[],
  input: Omit<NotifyInput, "recipientId">,
) {
  const unique = [...new Set(recipientIds)].filter(
    (id) => id !== input.actorId,
  );
  await Promise.all(
    unique.map((recipientId) => notify({ ...input, recipientId })),
  );
}
