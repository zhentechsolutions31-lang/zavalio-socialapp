"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toMessageDTO = void 0;
exports.registerChatHandlers = registerChatHandlers;
exports.isChatOpenAnywhere = isChatOpenAnywhere;
const node_crypto_1 = require("node:crypto");
const db_1 = require("../lib/db");
const chat_1 = require("../lib/chat");
const notifications_1 = require("./notifications");
var chat_2 = require("../lib/chat");
Object.defineProperty(exports, "toMessageDTO", { enumerable: true, get: function () { return chat_2.toMessageDTO; } });
class ChatError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
        this.name = "ChatError";
    }
}
const messageRateWindows = new Map();
const openChatBySocket = new Map();
const rateWindowCleanup = setInterval(() => {
    const now = Date.now();
    for (const [userId, window] of messageRateWindows) {
        if (window.timestamps.every((timestamp) => now - timestamp >= 5000)) {
            messageRateWindows.delete(userId);
        }
    }
}, 60_000);
rateWindowCleanup.unref();
function isRateLimited(userId) {
    const now = Date.now();
    const window = messageRateWindows.get(userId) ?? { timestamps: [] };
    window.timestamps = window.timestamps.filter((timestamp) => now - timestamp < 5000);
    if (window.timestamps.length >= 10) {
        messageRateWindows.set(userId, window);
        return true;
    }
    window.timestamps.push(now);
    messageRateWindows.set(userId, window);
    return false;
}
function respond(ack, response) {
    if (typeof ack === "function")
        ack(response);
}
function errorResponse(error) {
    if (error instanceof ChatError)
        return { ok: false, error: error.code };
    return { ok: false, error: "VALIDATION" };
}
function registerChatHandlers(io, socket) {
    const userId = socket.data.userId;
    const userName = socket.data.userName ?? "User";
    const typingTimers = new Map();
    const typingThrottles = new Map();
    async function markRead(conversationId, upToMessageId) {
        const result = await db_1.prisma.$transaction(async (tx) => {
            await (0, chat_1.lockConversation)(tx, conversationId);
            const conversation = await (0, chat_1.getConversationAccessTx)(tx, conversationId, userId);
            if (!conversation)
                throw new ChatError("NOT_A_MEMBER");
            const participant = conversation.participants.find((item) => item.userId === userId);
            const target = await tx.message.findFirst({
                where: {
                    id: upToMessageId,
                    conversationId,
                    createdAt: { gt: participant.clearedAt ?? new Date(0) },
                    deletedFor: { none: { userId } },
                },
                select: { id: true, createdAt: true },
            });
            if (!target)
                throw new ChatError("VALIDATION");
            const lastRead = await tx.messageRead.findFirst({
                where: { userId, message: { conversationId } },
                orderBy: [
                    { message: { createdAt: "desc" } },
                    { message: { id: "desc" } },
                ],
                select: { message: { select: { id: true, createdAt: true } } },
            });
            if (lastRead &&
                (lastRead.message.createdAt > target.createdAt ||
                    (lastRead.message.createdAt.getTime() ===
                        target.createdAt.getTime() &&
                        lastRead.message.id >= target.id))) {
                return { target, count: 0 };
            }
            const messages = await tx.message.findMany({
                where: {
                    conversationId,
                    senderId: { not: userId },
                    createdAt: { gt: participant.clearedAt ?? new Date(0) },
                    deletedFor: { none: { userId } },
                    reads: { none: { userId } },
                    OR: [
                        { createdAt: { lt: target.createdAt } },
                        { createdAt: target.createdAt, id: { lte: target.id } },
                    ],
                },
                select: { id: true },
            });
            if (messages.length > 0) {
                await tx.messageRead.createMany({
                    data: messages.map((message) => ({
                        messageId: message.id,
                        userId,
                        readAt: new Date(),
                    })),
                    skipDuplicates: true,
                });
            }
            await tx.conversationParticipant.update({
                where: { conversationId_userId: { conversationId, userId } },
                data: { lastReadAt: target.createdAt },
            });
            return { target, count: messages.length };
        });
        await (0, chat_1.emitConversationEvent)(io, conversationId, "message:seen", {
            conversationId,
            userId,
            upToMessageId: result.target.id,
        });
        await (0, chat_1.emitChatListUpdates)(io, conversationId);
        return result.count;
    }
    async function deliverNotifications(notificationIds) {
        await Promise.all(notificationIds.map((notificationId) => (0, notifications_1.emitNotification)(io, notificationId)));
    }
    socket.on("message:send", async (payload, ack) => {
        try {
            if (!payload || typeof payload !== "object") {
                throw new ChatError("VALIDATION");
            }
            const result = await db_1.prisma.$transaction(async (tx) => {
                await (0, chat_1.lockConversation)(tx, payload.conversationId);
                const conversation = await (0, chat_1.getConversationAccessTx)(tx, payload.conversationId, userId);
                if (!conversation)
                    throw new ChatError("NOT_A_MEMBER");
                if (!(await (0, chat_1.canSendToConversationTx)(tx, conversation, userId))) {
                    throw new ChatError("BLOCKED");
                }
                const validationError = await (0, chat_1.validateMessagePayloadTx)(tx, payload.conversationId, userId, payload);
                if (validationError)
                    throw new ChatError(validationError);
                const existing = await tx.message.findFirst({
                    where: {
                        conversationId: payload.conversationId,
                        senderId: userId,
                        clientTempId: payload.clientTempId,
                    },
                    select: { id: true },
                });
                if (existing) {
                    return { messageId: existing.id, notificationIds: [] };
                }
                if (isRateLimited(userId))
                    throw new ChatError("RATE_LIMITED");
                const message = await tx.message.create({
                    data: {
                        conversationId: payload.conversationId,
                        senderId: userId,
                        type: payload.type,
                        body: payload.body ?? null,
                        mediaUrl: payload.mediaUrl ?? null,
                        mediaName: payload.mediaName ?? null,
                        mediaSize: payload.mediaSize ?? null,
                        mediaDuration: payload.mediaDuration ?? null,
                        replyToId: payload.replyToId ?? null,
                        sharedPostId: payload.type === "POST_SHARE"
                            ? (payload.sharedPostId ?? null)
                            : null,
                        clientTempId: payload.clientTempId,
                    },
                    select: { id: true, createdAt: true },
                });
                await tx.conversation.update({
                    where: { id: payload.conversationId },
                    data: { lastMessageAt: message.createdAt },
                });
                const suppressed = new Set(conversation.participants
                    .filter((participant) => participant.userId !== userId &&
                    isChatOpenAnywhere(participant.userId, io, payload.conversationId))
                    .map((participant) => participant.userId));
                const notificationIds = await (0, chat_1.createMessageNotificationsTx)(tx, {
                    id: message.id,
                    conversationId: payload.conversationId,
                    senderId: userId,
                    type: payload.type,
                    body: payload.body ?? null,
                    mediaName: payload.mediaName ?? null,
                }, conversation.participants, suppressed);
                return { messageId: message.id, notificationIds };
            });
            const message = await (0, chat_1.emitMessageToConversation)(io, payload.conversationId, "message:new", result.messageId, socket.id);
            if (message)
                respond(ack, { ok: true, message });
            else
                respond(ack, { ok: false, error: "VALIDATION" });
            void (0, chat_1.emitChatListUpdates)(io, payload.conversationId);
            void deliverNotifications(result.notificationIds);
        }
        catch (error) {
            console.error("message:send error", error);
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:edit", async ({ messageId, body }, ack) => {
        try {
            if (typeof messageId !== "string" ||
                typeof body !== "string" ||
                !body.trim() ||
                body.length > 5000) {
                throw new ChatError("VALIDATION");
            }
            const updatedId = await db_1.prisma.$transaction(async (tx) => {
                const location = await tx.message.findUnique({
                    where: { id: messageId },
                    select: { conversationId: true },
                });
                if (!location)
                    throw new ChatError("VALIDATION");
                await (0, chat_1.lockConversation)(tx, location.conversationId);
                const message = await tx.message.findUnique({
                    where: { id: messageId },
                    select: {
                        id: true,
                        conversationId: true,
                        senderId: true,
                        type: true,
                        createdAt: true,
                        deletedForEveryoneAt: true,
                    },
                });
                if (!message)
                    throw new ChatError("VALIDATION");
                const conversation = await (0, chat_1.getConversationAccessTx)(tx, message.conversationId, userId);
                if (!conversation)
                    throw new ChatError("NOT_A_MEMBER");
                if (message.senderId !== userId ||
                    message.type !== "TEXT" ||
                    message.deletedForEveryoneAt ||
                    Date.now() - message.createdAt.getTime() > 15 * 60 * 1000) {
                    throw new ChatError("VALIDATION");
                }
                const updated = await tx.message.update({
                    where: { id: messageId },
                    data: { body: body.trim(), isEdited: true, editedAt: new Date() },
                    select: { id: true },
                });
                return { id: updated.id, conversationId: message.conversationId };
            });
            const message = await (0, chat_1.emitMessageToConversation)(io, updatedId.conversationId, "message:updated", updatedId.id, socket.id);
            if (message)
                respond(ack, { ok: true, message });
            else
                respond(ack, { ok: false, error: "VALIDATION" });
            await (0, chat_1.emitChatListUpdates)(io, updatedId.conversationId);
        }
        catch (error) {
            console.error("message:edit error", error);
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:delete", async ({ messageId, scope }, ack) => {
        try {
            if (typeof messageId !== "string" ||
                (scope !== "me" && scope !== "everyone")) {
                throw new ChatError("VALIDATION");
            }
            const result = await db_1.prisma.$transaction(async (tx) => {
                const location = await tx.message.findUnique({
                    where: { id: messageId },
                    select: { conversationId: true },
                });
                if (!location)
                    throw new ChatError("VALIDATION");
                await (0, chat_1.lockConversation)(tx, location.conversationId);
                const message = await tx.message.findUnique({
                    where: { id: messageId },
                    select: {
                        id: true,
                        conversationId: true,
                        senderId: true,
                        createdAt: true,
                    },
                });
                if (!message)
                    throw new ChatError("VALIDATION");
                const conversation = await (0, chat_1.getConversationAccessTx)(tx, message.conversationId, userId);
                if (!conversation)
                    throw new ChatError("NOT_A_MEMBER");
                if (scope === "me") {
                    await tx.deletedMessage.upsert({
                        where: { messageId_userId: { messageId, userId } },
                        create: { messageId, userId },
                        update: {},
                    });
                    return { scope, conversationId: message.conversationId };
                }
                if (message.senderId !== userId ||
                    Date.now() - message.createdAt.getTime() > 60 * 60 * 1000) {
                    throw new ChatError("VALIDATION");
                }
                for (const participant of conversation.participants) {
                    await (0, chat_1.lockUserPair)(tx, userId, participant.userId);
                }
                await tx.notification.deleteMany({
                    where: { messageId, type: "NEW_MESSAGE" },
                });
                await tx.message.update({
                    where: { id: messageId },
                    data: {
                        deletedForEveryoneAt: new Date(),
                        body: null,
                        mediaUrl: null,
                        mediaName: null,
                        mediaSize: null,
                        mediaDuration: null,
                        replyToId: null,
                        forwardedFromId: null,
                        sharedPostId: null,
                    },
                });
                return { scope, conversationId: message.conversationId };
            });
            if (result.scope === "me") {
                io.to(`user:${userId}`).emit("message:deleted-for-me", {
                    messageId,
                    conversationId: result.conversationId,
                });
            }
            else {
                await (0, chat_1.emitMessageToConversation)(io, result.conversationId, "message:updated", messageId, socket.id);
            }
            await (0, chat_1.emitChatListUpdates)(io, result.conversationId);
            respond(ack, { ok: true });
        }
        catch (error) {
            console.error("message:delete error", error);
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:react", async ({ messageId, emoji }, ack) => {
        try {
            if (typeof messageId !== "string" ||
                typeof emoji !== "string" ||
                !emoji ||
                emoji.length > 16) {
                throw new ChatError("VALIDATION");
            }
            const conversationId = await db_1.prisma.$transaction(async (tx) => {
                const location = await tx.message.findUnique({
                    where: { id: messageId },
                    select: { conversationId: true },
                });
                if (!location)
                    throw new ChatError("VALIDATION");
                await (0, chat_1.lockConversation)(tx, location.conversationId);
                const message = await tx.message.findUnique({
                    where: { id: messageId },
                    select: {
                        conversationId: true,
                        deletedForEveryoneAt: true,
                    },
                });
                if (!message || message.deletedForEveryoneAt) {
                    throw new ChatError("VALIDATION");
                }
                const conversation = await (0, chat_1.getConversationAccessTx)(tx, message.conversationId, userId);
                if (!conversation)
                    throw new ChatError("NOT_A_MEMBER");
                const existing = await tx.messageReaction.findUnique({
                    where: { messageId_userId_emoji: { messageId, userId, emoji } },
                    select: { messageId: true },
                });
                if (existing) {
                    await tx.messageReaction.delete({
                        where: { messageId_userId_emoji: { messageId, userId, emoji } },
                    });
                }
                else {
                    await tx.messageReaction.create({
                        data: { messageId, userId, emoji },
                    });
                }
                return message.conversationId;
            });
            const reactions = await (0, chat_1.getReactions)(messageId);
            await (0, chat_1.emitConversationEvent)(io, conversationId, "message:reaction", {
                messageId,
                reactions,
            });
            respond(ack, { ok: true, reactions });
        }
        catch (error) {
            console.error("message:react error", error);
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:read", async ({ conversationId, upToMessageId, }, ack) => {
        try {
            if (typeof conversationId !== "string" ||
                typeof upToMessageId !== "string") {
                throw new ChatError("VALIDATION");
            }
            const count = await markRead(conversationId, upToMessageId);
            respond(ack, { ok: true, readCount: count });
        }
        catch (error) {
            console.error("message:read error", error);
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:ack-delivered", async ({ conversationId, messageIds, }, ack) => {
        try {
            if (typeof conversationId !== "string" ||
                !Array.isArray(messageIds) ||
                messageIds.length > 100 ||
                messageIds.some((id) => typeof id !== "string")) {
                throw new ChatError("VALIDATION");
            }
            const participant = await db_1.prisma.conversationParticipant.findUnique({
                where: { conversationId_userId: { conversationId, userId } },
                select: { leftAt: true },
            });
            if (!participant || participant.leftAt)
                throw new ChatError("NOT_A_MEMBER");
            const ids = [...new Set(messageIds)];
            const messages = await db_1.prisma.message.findMany({
                where: { id: { in: ids }, conversationId },
                select: { id: true, senderId: true },
            });
            const bySender = new Map();
            for (const message of messages) {
                if (message.senderId === userId)
                    continue;
                const list = bySender.get(message.senderId) ?? [];
                list.push(message.id);
                bySender.set(message.senderId, list);
            }
            for (const [senderId, deliveredIds] of bySender) {
                io.to(`user:${senderId}`).emit("message:delivered", {
                    conversationId,
                    messageIds: deliveredIds,
                });
            }
            respond(ack, { ok: true });
        }
        catch (error) {
            respond(ack, errorResponse(error));
        }
    });
    socket.on("message:forward", async ({ messageId, toConversationId, clientTempId, }, ack) => {
        try {
            if (typeof messageId !== "string" ||
                typeof toConversationId !== "string" ||
                (clientTempId !== undefined &&
                    (typeof clientTempId !== "string" ||
                        !clientTempId ||
                        clientTempId.length > 100))) {
                throw new ChatError("VALIDATION");
            }
            const result = await db_1.prisma.$transaction(async (tx) => {
                const location = await tx.message.findUnique({
                    where: { id: messageId },
                    select: { conversationId: true },
                });
                if (!location)
                    throw new ChatError("VALIDATION");
                const locked = [
                    ...new Set([location.conversationId, toConversationId]),
                ].sort();
                for (const conversationId of locked) {
                    await (0, chat_1.lockConversation)(tx, conversationId);
                }
                const original = await tx.message.findUnique({
                    where: { id: messageId },
                    select: {
                        id: true,
                        conversationId: true,
                        type: true,
                        body: true,
                        mediaUrl: true,
                        mediaName: true,
                        mediaSize: true,
                        mediaDuration: true,
                        sharedPostId: true,
                        deletedForEveryoneAt: true,
                    },
                });
                if (!original ||
                    original.deletedForEveryoneAt ||
                    !["TEXT", "IMAGE", "VIDEO", "FILE", "VOICE", "POST_SHARE"].includes(original.type)) {
                    throw new ChatError("VALIDATION");
                }
                const [source, target] = await Promise.all([
                    (0, chat_1.getConversationAccessTx)(tx, original.conversationId, userId),
                    (0, chat_1.getConversationAccessTx)(tx, toConversationId, userId),
                ]);
                if (!source || !target)
                    throw new ChatError("NOT_A_MEMBER");
                if (!(await (0, chat_1.canSendToConversationTx)(tx, source, userId))) {
                    throw new ChatError("BLOCKED");
                }
                if (!(await (0, chat_1.canSendToConversationTx)(tx, target, userId))) {
                    throw new ChatError("BLOCKED");
                }
                const forwardClientTempId = clientTempId ?? `fwd-${(0, node_crypto_1.randomUUID)()}`;
                const existing = await tx.message.findFirst({
                    where: {
                        conversationId: toConversationId,
                        senderId: userId,
                        clientTempId: forwardClientTempId,
                    },
                    select: { id: true },
                });
                if (existing) {
                    return {
                        messageId: existing.id,
                        conversationId: toConversationId,
                        notificationIds: [],
                    };
                }
                if (isRateLimited(userId))
                    throw new ChatError("RATE_LIMITED");
                const hidden = await tx.deletedMessage.findUnique({
                    where: { messageId_userId: { messageId, userId } },
                    select: { messageId: true },
                });
                if (hidden)
                    throw new ChatError("VALIDATION");
                const payload = {
                    conversationId: toConversationId,
                    clientTempId: forwardClientTempId,
                    type: original.type,
                    body: original.body ?? undefined,
                    mediaUrl: original.mediaUrl ?? undefined,
                    mediaName: original.mediaName ?? undefined,
                    mediaSize: original.mediaSize ?? undefined,
                    mediaDuration: original.mediaDuration ?? undefined,
                    sharedPostId: original.sharedPostId ?? undefined,
                };
                const validationError = await (0, chat_1.validateMessagePayloadTx)(tx, toConversationId, userId, payload);
                if (validationError)
                    throw new ChatError(validationError);
                const forwarded = await tx.message.create({
                    data: {
                        conversationId: toConversationId,
                        senderId: userId,
                        type: original.type,
                        body: original.body,
                        mediaUrl: original.mediaUrl,
                        mediaName: original.mediaName,
                        mediaSize: original.mediaSize,
                        mediaDuration: original.mediaDuration,
                        sharedPostId: original.sharedPostId,
                        forwardedFromId: original.id,
                        clientTempId: payload.clientTempId,
                    },
                    select: { id: true, createdAt: true },
                });
                await tx.conversation.update({
                    where: { id: toConversationId },
                    data: { lastMessageAt: forwarded.createdAt },
                });
                const suppressed = new Set(target.participants
                    .filter((participant) => participant.userId !== userId &&
                    isChatOpenAnywhere(participant.userId, io, toConversationId))
                    .map((participant) => participant.userId));
                const notificationIds = await (0, chat_1.createMessageNotificationsTx)(tx, {
                    id: forwarded.id,
                    conversationId: toConversationId,
                    senderId: userId,
                    type: original.type,
                    body: original.body,
                    mediaName: original.mediaName,
                }, target.participants, suppressed);
                return {
                    messageId: forwarded.id,
                    conversationId: toConversationId,
                    notificationIds,
                };
            });
            const message = await (0, chat_1.emitMessageToConversation)(io, result.conversationId, "message:new", result.messageId, socket.id);
            if (message)
                respond(ack, { ok: true, message });
            else
                respond(ack, { ok: false, error: "VALIDATION" });
            void (0, chat_1.emitChatListUpdates)(io, result.conversationId);
            void deliverNotifications(result.notificationIds);
        }
        catch (error) {
            console.error("message:forward error", error);
            respond(ack, errorResponse(error));
        }
    });
    function emitTyping(conversationId, isTyping) {
        void (0, chat_1.emitConversationEvent)(io, conversationId, "typing:update", {
            conversationId,
            userId,
            name: userName,
            isTyping,
        }).catch(() => undefined);
    }
    async function memberConversationId(value) {
        if (typeof value !== "string")
            return null;
        const participant = await db_1.prisma.conversationParticipant.findUnique({
            where: { conversationId_userId: { conversationId: value, userId } },
            select: { leftAt: true },
        });
        return participant && !participant.leftAt ? value : null;
    }
    socket.on("typing:start", ({ conversationId }) => {
        void (async () => {
            const activeConversationId = await memberConversationId(conversationId);
            if (!activeConversationId)
                return;
            const now = Date.now();
            if ((typingThrottles.get(activeConversationId) ?? 0) > now - 1000)
                return;
            typingThrottles.set(activeConversationId, now);
            emitTyping(activeConversationId, true);
            clearTimeout(typingTimers.get(activeConversationId));
            typingTimers.set(activeConversationId, setTimeout(() => {
                emitTyping(activeConversationId, false);
                typingTimers.delete(activeConversationId);
            }, 3000));
        })().catch(() => undefined);
    });
    socket.on("typing:stop", ({ conversationId }) => {
        void (async () => {
            const activeConversationId = await memberConversationId(conversationId);
            if (!activeConversationId)
                return;
            clearTimeout(typingTimers.get(activeConversationId));
            typingTimers.delete(activeConversationId);
            emitTyping(activeConversationId, false);
        })().catch(() => undefined);
    });
    socket.on("chat:open", ({ conversationId }) => {
        void (async () => {
            const activeConversationId = await memberConversationId(conversationId);
            if (!activeConversationId)
                return;
            openChatBySocket.set(socket.id, activeConversationId);
            socket.data.openChat = activeConversationId;
            const latest = await db_1.prisma.message.findFirst({
                where: {
                    conversationId: activeConversationId,
                    deletedFor: { none: { userId } },
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                select: { id: true },
            });
            if (latest)
                await markRead(activeConversationId, latest.id);
        })().catch(() => undefined);
    });
    socket.on("chat:close", ({ conversationId }) => {
        if (typeof conversationId !== "string" ||
            openChatBySocket.get(socket.id) !== conversationId) {
            return;
        }
        openChatBySocket.delete(socket.id);
        socket.data.openChat = undefined;
        clearTimeout(typingTimers.get(conversationId));
        typingTimers.delete(conversationId);
        emitTyping(conversationId, false);
    });
    socket.on("conversation:join", async ({ conversationId }, ack) => {
        try {
            const activeConversationId = await memberConversationId(conversationId);
            if (!activeConversationId)
                throw new ChatError("NOT_A_MEMBER");
            await socket.join(`conversation:${activeConversationId}`);
            respond(ack, { ok: true });
        }
        catch (error) {
            respond(ack, errorResponse(error));
        }
    });
    socket.on("disconnect", () => {
        openChatBySocket.delete(socket.id);
        for (const [conversationId, timer] of typingTimers) {
            clearTimeout(timer);
            emitTyping(conversationId, false);
        }
        typingTimers.clear();
        typingThrottles.clear();
    });
}
/** Check whether any of the user's sockets currently has this chat open. */
function isChatOpenAnywhere(userId, io, conversationId) {
    const room = io.sockets.adapter.rooms.get(`user:${userId}`);
    if (!room)
        return false;
    for (const socketId of room) {
        const target = io.sockets.sockets.get(socketId);
        if (!target)
            continue;
        if (openChatBySocket.get(socketId) === conversationId ||
            target.data.openChat === conversationId) {
            return true;
        }
    }
    return false;
}
//# sourceMappingURL=chat.js.map