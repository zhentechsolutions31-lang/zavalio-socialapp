"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageInclude = exports.chatUserSelect = void 0;
exports.lockConversation = lockConversation;
exports.lockUserPair = lockUserPair;
exports.getConversationAccessTx = getConversationAccessTx;
exports.canSendToConversationTx = canSendToConversationTx;
exports.validateMessagePayloadTx = validateMessagePayloadTx;
exports.serializeMessage = serializeMessage;
exports.toMessageDTO = toMessageDTO;
exports.emitConversationEvent = emitConversationEvent;
exports.emitMessageToConversation = emitMessageToConversation;
exports.getReactions = getReactions;
exports.emitChatListUpdates = emitChatListUpdates;
exports.createMessageNotificationsTx = createMessageNotificationsTx;
const db_1 = require("./db");
exports.chatUserSelect = {
    id: true,
    name: true,
    username: true,
    avatarUrl: true,
    isPrivate: true,
    isDeactivated: true,
    whoCanMessage: true,
};
exports.messageInclude = {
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
            author: { select: exports.chatUserSelect },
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
};
async function lockConversation(tx, conversationId) {
    await tx.$queryRaw `
    SELECT id FROM \`Conversation\` WHERE id = ${conversationId} FOR UPDATE
  `;
}
async function lockUserPair(tx, firstUserId, secondUserId) {
    const [first, second] = firstUserId < secondUserId
        ? [firstUserId, secondUserId]
        : [secondUserId, firstUserId];
    await tx.$queryRaw `
    SELECT id FROM \`User\`
    WHERE id IN (${first}, ${second})
    ORDER BY id
    FOR UPDATE
  `;
}
const conversationAccessInclude = {
    participants: {
        where: { leftAt: null },
        include: { user: { select: exports.chatUserSelect } },
        orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
    },
};
async function getConversationAccessTx(tx, conversationId, userId) {
    const conversation = await tx.conversation.findUnique({
        where: { id: conversationId },
        include: conversationAccessInclude,
    });
    if (!conversation)
        return null;
    const participant = conversation.participants.find((item) => item.userId === userId);
    if (!participant || participant.user.isDeactivated)
        return null;
    return conversation;
}
async function canSendToConversationTx(tx, conversation, senderId) {
    const recipients = conversation.participants.filter((participant) => participant.userId !== senderId);
    if (recipients.length === 0)
        return false;
    if (recipients.some((participant) => participant.user.isDeactivated || participant.userId === senderId)) {
        return false;
    }
    // A block must not be bypassed through a shared group conversation.
    for (const recipient of [...recipients].sort((a, b) => a.userId.localeCompare(b.userId))) {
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
        if (block)
            return false;
    }
    if (conversation.isGroup)
        return true;
    const recipient = recipients[0];
    if (recipient.user.whoCanMessage === "EVERYONE")
        return true;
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
function isCloudinaryUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && url.hostname === "res.cloudinary.com";
    }
    catch {
        return false;
    }
}
async function validateMessagePayloadTx(tx, conversationId, viewerId, payload) {
    if (!payload.conversationId ||
        typeof payload.clientTempId !== "string" ||
        !payload.clientTempId ||
        payload.clientTempId.length > 100) {
        return "VALIDATION";
    }
    if (!["TEXT", "IMAGE", "VIDEO", "FILE", "VOICE", "POST_SHARE"].includes(payload.type)) {
        return "VALIDATION";
    }
    if (payload.body !== undefined && typeof payload.body !== "string") {
        return "VALIDATION";
    }
    if (payload.body && payload.body.length > 5000)
        return "VALIDATION";
    if (payload.mediaName && payload.mediaName.length > 255)
        return "VALIDATION";
    if ((payload.type === "TEXT" || payload.type === "POST_SHARE") &&
        (payload.mediaUrl ||
            payload.mediaName ||
            payload.mediaSize !== undefined ||
            payload.mediaDuration !== undefined)) {
        return "VALIDATION";
    }
    if (payload.type === "TEXT" && !payload.body?.trim())
        return "VALIDATION";
    if (payload.mediaSize !== undefined &&
        (!Number.isInteger(payload.mediaSize) ||
            payload.mediaSize <= 0 ||
            payload.mediaSize > 25 * 1024 * 1024)) {
        return "VALIDATION";
    }
    if (payload.mediaDuration !== undefined &&
        (!Number.isInteger(payload.mediaDuration) ||
            payload.mediaDuration <= 0 ||
            payload.mediaDuration > 3600)) {
        return "VALIDATION";
    }
    if (payload.type === "VOICE" && (payload.mediaSize ?? 0) > 5 * 1024 * 1024) {
        return "VALIDATION";
    }
    if (payload.type !== "TEXT" && payload.type !== "POST_SHARE") {
        if (typeof payload.mediaUrl !== "string" ||
            !isCloudinaryUrl(payload.mediaUrl)) {
            return "INVALID_MEDIA";
        }
    }
    if ((payload.type === "IMAGE" || payload.type === "VIDEO") &&
        !payload.mediaName) {
        return "VALIDATION";
    }
    if (payload.replyToId) {
        const reply = await tx.message.findFirst({
            where: { id: payload.replyToId, conversationId },
            select: { id: true },
        });
        if (!reply)
            return "VALIDATION";
    }
    if (payload.sharedPostId && payload.type !== "POST_SHARE") {
        return "VALIDATION";
    }
    if (payload.type === "POST_SHARE") {
        if (!payload.sharedPostId)
            return "VALIDATION";
        const post = await tx.post.findUnique({
            where: { id: payload.sharedPostId },
            select: {
                authorId: true,
                author: { select: { isPrivate: true, isDeactivated: true } },
            },
        });
        if (!post || post.author.isDeactivated)
            return "VALIDATION";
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
            if (!follow)
                return "VALIDATION";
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
        if (block)
            return "VALIDATION";
    }
    return null;
}
function canViewReference(reference, viewer) {
    if (!viewer)
        return true;
    if (reference.deletedForEveryoneAt)
        return false;
    if (viewer.clearedAt &&
        reference.createdAt.getTime() <= viewer.clearedAt.getTime()) {
        return false;
    }
    return !reference.deletedFor.some((item) => item.userId === viewer.userId);
}
function serializeMessage(message, viewer) {
    const grouped = new Map();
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
        forwardedFrom: message.forwardedFrom && canViewReference(message.forwardedFrom, viewer)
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
async function toMessageDTO(message, viewer) {
    const full = await db_1.prisma.message.findUniqueOrThrow({
        where: { id: message.id },
        include: exports.messageInclude,
    });
    return serializeMessage(full, viewer);
}
async function pruneConversationRoom(io, conversationId, activeUserIds) {
    const room = io.sockets.adapter.rooms.get(`conversation:${conversationId}`);
    if (!room)
        return;
    for (const socketId of room) {
        const target = io.sockets.sockets.get(socketId);
        if (!target || !activeUserIds.has(target.data.userId)) {
            await target?.leave(`conversation:${conversationId}`);
        }
    }
}
async function emitConversationEvent(io, conversationId, event, payload) {
    const participants = await db_1.prisma.conversationParticipant.findMany({
        where: { conversationId, leftAt: null },
        select: { userId: true },
    });
    await pruneConversationRoom(io, conversationId, new Set(participants.map((participant) => participant.userId)));
    io.to(`conversation:${conversationId}`).emit(event, payload);
}
async function emitMessageToConversation(io, conversationId, event, messageId, excludeSocketId) {
    const message = await db_1.prisma.message.findUnique({
        where: { id: messageId },
        include: exports.messageInclude,
    });
    if (!message)
        return null;
    const participants = await db_1.prisma.conversationParticipant.findMany({
        where: { conversationId, leftAt: null },
        select: { userId: true, clearedAt: true },
    });
    await pruneConversationRoom(io, conversationId, new Set(participants.map((participant) => participant.userId)));
    for (const participant of participants) {
        const dto = serializeMessage(message, participant);
        const recipientRoom = io.to(`user:${participant.userId}`);
        if (excludeSocketId)
            recipientRoom.except(excludeSocketId);
        recipientRoom.emit(event, dto);
    }
    return serializeMessage(message);
}
async function getReactions(messageId) {
    const rows = await db_1.prisma.messageReaction.findMany({
        where: { messageId },
        select: { emoji: true, userId: true },
    });
    const grouped = new Map();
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
async function emitChatListUpdates(io, conversationId) {
    const conversation = await db_1.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: { where: { leftAt: null } } },
    });
    if (!conversation)
        return;
    await Promise.all(conversation.participants.map(async (participant) => {
        const visibility = {
            createdAt: { gt: participant.clearedAt ?? new Date(0) },
            deletedFor: { none: { userId: participant.userId } },
        };
        const [last, unreadCount] = await Promise.all([
            db_1.prisma.message.findFirst({
                where: { conversationId, ...visibility },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                include: exports.messageInclude,
            }),
            db_1.prisma.message.count({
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
    }));
}
function messagePreview(message) {
    if (message.body?.trim()) {
        return message.body.replace(/\s+/g, " ").trim().slice(0, 255);
    }
    if (message.type === "IMAGE")
        return "Sent a photo";
    if (message.type === "VIDEO")
        return "Sent a video";
    if (message.type === "VOICE")
        return "Sent a voice note";
    if (message.type === "FILE") {
        return `Sent a file${message.mediaName ? `: ${message.mediaName}` : ""}`.slice(0, 255);
    }
    if (message.type === "POST_SHARE")
        return "Shared a post";
    return "Sent you a message";
}
async function createMessageNotificationsTx(tx, message, recipients, suppressedUserIds) {
    const ids = [];
    for (const recipient of [...recipients].sort((a, b) => a.userId.localeCompare(b.userId))) {
        if (recipient.userId === message.senderId ||
            recipient.isMuted ||
            suppressedUserIds.has(recipient.userId)) {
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
        if (block ||
            !actor ||
            !target ||
            actor.isDeactivated ||
            target.isDeactivated ||
            target.muteAllNotifications) {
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
//# sourceMappingURL=chat.js.map