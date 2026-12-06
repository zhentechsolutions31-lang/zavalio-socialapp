"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNotificationHandlers = registerNotificationHandlers;
exports.emitNotificationCount = emitNotificationCount;
exports.emitNotification = emitNotification;
const db_1 = require("../lib/db");
function registerNotificationHandlers(io, socket) {
    // Notifications are also pushed by REST actions through POST /internal/emit.
    // A sync event lets newly connected clients recover a count emitted before
    // their socket listeners finished attaching.
    socket.on("notification:sync", () => {
        void emitNotificationCount(io, socket.data.userId);
    });
}
function visibleNotificationCount(tx, userId) {
    return tx.notification.count({
        where: {
            recipientId: userId,
            isRead: false,
            actor: {
                isDeactivated: false,
                blocksMade: { none: { blockedId: userId } },
                blocksGot: { none: { blockerId: userId } },
            },
        },
    });
}
async function emitNotificationCount(io, userId) {
    try {
        const count = await visibleNotificationCount(db_1.prisma, userId);
        io.to(`user:${userId}`).emit("notification:count", { count });
    }
    catch (error) {
        console.error("emitNotificationCount error", error);
    }
}
/** Called by the internal HTTP endpoint to emit a notification to a user's personal room. */
async function emitNotification(io, notificationId) {
    try {
        const target = await db_1.prisma.notification.findUnique({
            where: { id: notificationId },
            select: { recipientId: true, actorId: true },
        });
        if (!target)
            return;
        const userId = target.recipientId;
        const [first, second] = target.actorId < userId
            ? [target.actorId, userId]
            : [userId, target.actorId];
        await db_1.prisma.$transaction(async (tx) => {
            // Hold the same sorted pair locks as the Next.js block/deactivation
            // paths through the emit, closing the check-then-emit privacy race.
            await tx.$queryRaw `
        SELECT id FROM \`User\`
        WHERE id IN (${first}, ${second})
        ORDER BY id
        FOR UPDATE
      `;
            const notification = await tx.notification.findUnique({
                where: { id: notificationId },
                include: {
                    actor: {
                        select: {
                            id: true,
                            name: true,
                            username: true,
                            avatarUrl: true,
                            isDeactivated: true,
                        },
                    },
                },
            });
            if (!notification || notification.recipientId !== userId)
                return;
            const block = await tx.block.findFirst({
                where: {
                    OR: [
                        { blockerId: notification.actorId, blockedId: userId },
                        { blockerId: userId, blockedId: notification.actorId },
                    ],
                },
                select: { blockerId: true },
            });
            let suppressed = Boolean(block || notification.actor.isDeactivated);
            if (!suppressed &&
                notification.type === "NEW_MESSAGE" &&
                notification.messageId &&
                notification.conversationId) {
                const [message, participant] = await Promise.all([
                    tx.message.findUnique({
                        where: { id: notification.messageId },
                        select: {
                            createdAt: true,
                            deletedForEveryoneAt: true,
                            deletedFor: {
                                where: { userId },
                                select: { userId: true },
                            },
                        },
                    }),
                    tx.conversationParticipant.findUnique({
                        where: {
                            conversationId_userId: {
                                conversationId: notification.conversationId,
                                userId,
                            },
                        },
                        select: { leftAt: true, clearedAt: true },
                    }),
                ]);
                suppressed =
                    !message ||
                        Boolean(message.deletedForEveryoneAt) ||
                        Boolean(participant?.leftAt) ||
                        Boolean(participant?.clearedAt &&
                            message.createdAt.getTime() <= participant.clearedAt.getTime()) ||
                        message.deletedFor.length > 0;
            }
            if (suppressed) {
                // A block, deletion, or history clear may have committed after the
                // notification was created. Remove it before exposing any content.
                await tx.notification.deleteMany({ where: { id: notification.id } });
            }
            // Count only notifications whose actor is still visible to this recipient.
            const count = await visibleNotificationCount(tx, userId);
            if (!suppressed) {
                const dto = {
                    id: notification.id,
                    type: notification.type,
                    actor: {
                        id: notification.actor.id,
                        name: notification.actor.name,
                        username: notification.actor.username,
                        avatarUrl: notification.actor.avatarUrl,
                    },
                    postId: notification.postId,
                    commentId: notification.commentId,
                    conversationId: notification.conversationId,
                    messageId: notification.messageId,
                    message: notification.message,
                    isRead: notification.isRead,
                    createdAt: notification.createdAt.toISOString(),
                };
                io.to(`user:${userId}`).emit("notification:new", dto);
            }
            io.to(`user:${userId}`).emit("notification:count", { count });
        });
    }
    catch (err) {
        console.error("emitNotification error", err);
    }
}
//# sourceMappingURL=notifications.js.map