"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCallHandlers = registerCallHandlers;
const db_1 = require("../lib/db");
const presence_1 = require("./presence");
const chat_1 = require("./chat");
const notifications_1 = require("./notifications");
const RINGING_TIMEOUT_SEC = 45;
const CALL_RECONNECT_GRACE_SEC = 10;
// Map: callId → timeout handle for ringing timeout
const ringingTimers = new Map();
// Map: callId → timeout handle for disconnect grace period
const disconnectTimers = new Map();
function registerCallHandlers(io, socket) {
    const userId = socket.data.userId;
    // ── call:initiate ──────────────────────────────────────────────────────────
    socket.on("call:initiate", async ({ conversationId, calleeId, type, }, ack) => {
        try {
            // Validate conversation membership for both users
            const [callerPart, calleePart] = await Promise.all([
                db_1.prisma.conversationParticipant.findUnique({
                    where: {
                        conversationId_userId: { conversationId, userId },
                    },
                }),
                db_1.prisma.conversationParticipant.findUnique({
                    where: {
                        conversationId_userId: { conversationId, userId: calleeId },
                    },
                }),
            ]);
            if (!callerPart ||
                !calleePart ||
                callerPart.leftAt ||
                calleePart.leftAt) {
                return ack?.({ ok: false, error: "NOT_A_MEMBER" });
            }
            // Block check
            const block = await db_1.prisma.block.findFirst({
                where: {
                    OR: [
                        { blockerId: userId, blockedId: calleeId },
                        { blockerId: calleeId, blockedId: userId },
                    ],
                },
            });
            if (block)
                return ack?.({ ok: false, error: "BLOCKED" });
            // Check if callee is in an active call
            const activeCalls = await db_1.prisma.call.findFirst({
                where: {
                    OR: [{ callerId: calleeId }, { calleeId }],
                    status: { in: ["RINGING", "ONGOING"] },
                },
            });
            if (activeCalls) {
                // Create BUSY call record anyway (for history)
                const busyCall = await db_1.prisma.call.create({
                    data: {
                        conversationId,
                        callerId: userId,
                        calleeId,
                        type,
                        status: "BUSY",
                    },
                });
                await writeCallLog(io, busyCall.conversationId, userId, calleeId, busyCall);
                return ack?.({ ok: false, error: "BUSY", callId: busyCall.id });
            }
            // Create Call row (status RINGING)
            const call = await db_1.prisma.call.create({
                data: {
                    conversationId,
                    callerId: userId,
                    calleeId,
                    type,
                    status: "RINGING",
                },
            });
            const caller = await db_1.prisma.user.findUniqueOrThrow({
                where: { id: userId },
                select: {
                    id: true,
                    name: true,
                    username: true,
                    avatarUrl: true,
                    isPrivate: true,
                },
            });
            const callerDTO = {
                id: caller.id,
                name: caller.name,
                username: caller.username,
                avatarUrl: caller.avatarUrl,
                isPrivate: caller.isPrivate,
                followersCount: 0,
                followingCount: 0,
                postsCount: 0,
            };
            const callPayload = {
                callId: call.id,
                conversationId,
                type,
                caller: callerDTO,
            };
            // If callee has no socket, record as MISSED immediately
            if (!(0, presence_1.isOnline)(calleeId)) {
                await db_1.prisma.call.update({
                    where: { id: call.id },
                    data: { status: "MISSED" },
                });
                await writeCallLog(io, conversationId, userId, calleeId, {
                    ...call,
                    status: "MISSED",
                });
                await notifyMissedCall(io, userId, calleeId, type);
                return ack?.({ ok: false, error: "USER_OFFLINE", callId: call.id });
            }
            // Forward to callee's personal room
            io.to(`user:${calleeId}`).emit("call:initiate", callPayload);
            // 45s ringing timeout
            const timer = setTimeout(async () => {
                ringingTimers.delete(call.id);
                const current = await db_1.prisma.call.findUnique({
                    where: { id: call.id },
                });
                if (!current || current.status !== "RINGING")
                    return;
                await db_1.prisma.call.update({
                    where: { id: call.id },
                    data: { status: "MISSED" },
                });
                io.to(`user:${userId}`).emit("call:ringing-timeout", {
                    callId: call.id,
                });
                io.to(`user:${calleeId}`).emit("call:ringing-timeout", {
                    callId: call.id,
                });
                await writeCallLog(io, conversationId, userId, calleeId, {
                    ...call,
                    status: "MISSED",
                });
                await notifyMissedCall(io, userId, calleeId, type);
            }, RINGING_TIMEOUT_SEC * 1000);
            ringingTimers.set(call.id, timer);
            ack?.({ ok: true, callId: call.id });
        }
        catch (err) {
            console.error("call:initiate error", err);
            ack?.({ ok: false, error: "VALIDATION" });
        }
    });
    // ── call:accept ────────────────────────────────────────────────────────────
    socket.on("call:accept", async ({ callId }, ack) => {
        try {
            const call = await db_1.prisma.call.findUnique({ where: { id: callId } });
            if (!call || call.calleeId !== userId || call.status !== "RINGING") {
                return ack?.({ ok: false, error: "VALIDATION" });
            }
            clearTimeout(ringingTimers.get(callId));
            ringingTimers.delete(callId);
            await db_1.prisma.call.update({
                where: { id: callId },
                data: { status: "ONGOING", startedAt: new Date() },
            });
            io.to(`user:${call.callerId}`).emit("call:accept", { callId });
            ack?.({ ok: true });
        }
        catch (err) {
            console.error("call:accept error", err);
            ack?.({ ok: false, error: "VALIDATION" });
        }
    });
    // ── call:decline ───────────────────────────────────────────────────────────
    socket.on("call:decline", async ({ callId }, ack) => {
        try {
            const call = await db_1.prisma.call.findUnique({ where: { id: callId } });
            if (!call || call.calleeId !== userId) {
                return ack?.({ ok: false, error: "VALIDATION" });
            }
            clearTimeout(ringingTimers.get(callId));
            ringingTimers.delete(callId);
            const updated = await db_1.prisma.call.update({
                where: { id: callId },
                data: { status: "DECLINED", endedAt: new Date() },
            });
            io.to(`user:${call.callerId}`).emit("call:decline", { callId });
            await writeCallLog(io, call.conversationId, call.callerId, call.calleeId, updated);
            ack?.({ ok: true });
        }
        catch (err) {
            console.error("call:decline error", err);
            ack?.({ ok: false, error: "VALIDATION" });
        }
    });
    // ── call:cancel (caller hangs up before answer) ────────────────────────────
    socket.on("call:cancel", async ({ callId }, ack) => {
        try {
            const call = await db_1.prisma.call.findUnique({ where: { id: callId } });
            if (!call || call.callerId !== userId) {
                return ack?.({ ok: false, error: "VALIDATION" });
            }
            clearTimeout(ringingTimers.get(callId));
            ringingTimers.delete(callId);
            // If callee never saw it → MISSED, else CANCELLED
            const callee = await db_1.prisma.user.findUnique({
                where: { id: call.calleeId },
                select: { lastSeenAt: true },
            });
            const wasSeenByCallee = callee?.lastSeenAt &&
                callee.lastSeenAt.getTime() > call.createdAt.getTime();
            const status = wasSeenByCallee ? "CANCELLED" : "MISSED";
            const updated = await db_1.prisma.call.update({
                where: { id: callId },
                data: { status, endedAt: new Date() },
            });
            io.to(`user:${call.calleeId}`).emit("call:cancel", { callId });
            await writeCallLog(io, call.conversationId, call.callerId, call.calleeId, updated);
            if (status === "MISSED") {
                await notifyMissedCall(io, call.callerId, call.calleeId, call.type);
            }
            ack?.({ ok: true });
        }
        catch (err) {
            console.error("call:cancel error", err);
            ack?.({ ok: false, error: "VALIDATION" });
        }
    });
    // ── call:end ───────────────────────────────────────────────────────────────
    socket.on("call:end", async ({ callId, reason }, ack) => {
        try {
            const call = await db_1.prisma.call.findUnique({ where: { id: callId } });
            if (!call || (call.callerId !== userId && call.calleeId !== userId)) {
                return ack?.({ ok: false, error: "VALIDATION" });
            }
            clearTimeout(ringingTimers.get(callId));
            ringingTimers.delete(callId);
            const endedAt = new Date();
            const durationSec = call.startedAt
                ? Math.round((endedAt.getTime() - call.startedAt.getTime()) / 1000)
                : null;
            const updated = await db_1.prisma.call.update({
                where: { id: callId },
                data: {
                    status: "ENDED",
                    endedAt,
                    durationSec,
                },
            });
            const other = call.callerId === userId ? call.calleeId : call.callerId;
            io.to(`user:${other}`).emit("call:end", {
                callId,
                reason: reason ?? "ended",
            });
            await writeCallLog(io, call.conversationId, call.callerId, call.calleeId, updated);
            ack?.({ ok: true });
        }
        catch (err) {
            console.error("call:end error", err);
            ack?.({ ok: false, error: "VALIDATION" });
        }
    });
    // ── WebRTC signaling pass-through ──────────────────────────────────────────
    for (const event of [
        "call:offer",
        "call:answer",
        "call:ice-candidate",
    ]) {
        socket.on(event, async (payload) => {
            try {
                const call = await db_1.prisma.call.findUnique({
                    where: { id: payload.callId },
                });
                if (!call || (call.callerId !== userId && call.calleeId !== userId))
                    return;
                const target = call.callerId === userId ? call.calleeId : call.callerId;
                io.to(`user:${target}`).emit(event, payload);
            }
            catch {
                /* ignore */
            }
        });
    }
    // ── call:media-toggle ──────────────────────────────────────────────────────
    socket.on("call:media-toggle", async ({ callId, micOn, camOn, }) => {
        try {
            const call = await db_1.prisma.call.findUnique({ where: { id: callId } });
            if (!call || (call.callerId !== userId && call.calleeId !== userId))
                return;
            const target = call.callerId === userId ? call.calleeId : call.callerId;
            io.to(`user:${target}`).emit("call:media-toggle", {
                callId,
                micOn,
                camOn,
            });
        }
        catch {
            /* ignore */
        }
    });
    // ── Handle disconnect mid-call (10s grace period) ─────────────────────────
    socket.on("disconnect", async () => {
        // Find any ONGOING or RINGING calls for this user
        const activeCalls = await db_1.prisma.call.findMany({
            where: {
                OR: [{ callerId: userId }, { calleeId: userId }],
                status: { in: ["RINGING", "ONGOING"] },
            },
        });
        for (const call of activeCalls) {
            if (disconnectTimers.has(call.id))
                continue; // already waiting
            const timer = setTimeout(async () => {
                disconnectTimers.delete(call.id);
                const current = await db_1.prisma.call.findUnique({
                    where: { id: call.id },
                });
                if (!current || !["RINGING", "ONGOING"].includes(current.status))
                    return;
                // End due to network disconnect
                const endedAt = new Date();
                const durationSec = current.startedAt
                    ? Math.round((endedAt.getTime() - current.startedAt.getTime()) / 1000)
                    : null;
                const updated = await db_1.prisma.call.update({
                    where: { id: call.id },
                    data: {
                        status: current.status === "RINGING" ? "MISSED" : "ENDED",
                        endedAt,
                        durationSec,
                    },
                });
                const other = call.callerId === userId ? call.calleeId : call.callerId;
                io.to(`user:${other}`).emit("call:end", {
                    callId: call.id,
                    reason: "network",
                });
                clearTimeout(ringingTimers.get(call.id));
                ringingTimers.delete(call.id);
                await writeCallLog(io, call.conversationId, call.callerId, call.calleeId, updated);
                if (updated.status === "MISSED") {
                    await notifyMissedCall(io, call.callerId, call.calleeId, call.type);
                }
            }, CALL_RECONNECT_GRACE_SEC * 1000);
            disconnectTimers.set(call.id, timer);
        }
    });
}
/** Writes a CALL_LOG message into the conversation and broadcasts it. */
async function writeCallLog(io, conversationId, callerId, calleeId, call) {
    try {
        const body = JSON.stringify({
            callId: call.id,
            callType: call.type,
            status: call.status,
            durationSec: call.durationSec ?? null,
        });
        const message = await db_1.prisma.message.create({
            data: {
                conversationId,
                senderId: callerId,
                type: "CALL_LOG",
                body,
                clientTempId: `calllog-${call.id}`,
            },
        });
        const dto = await (0, chat_1.toMessageDTO)(message);
        io.to(`conversation:${conversationId}`).emit("message:new", dto);
    }
    catch (err) {
        console.error("writeCallLog error", err);
    }
}
/**
 * Persist a MISSED_CALL notification for the callee and push it live. No-ops
 * for blocked pairs and deactivated users. The call type is stored in the
 * notification `message` so the client can label it "Missed video/audio call".
 */
async function notifyMissedCall(io, callerId, calleeId, callType) {
    try {
        const [actor, recipient, block] = await Promise.all([
            db_1.prisma.user.findUnique({
                where: { id: callerId },
                select: { isDeactivated: true },
            }),
            db_1.prisma.user.findUnique({
                where: { id: calleeId },
                select: { isDeactivated: true },
            }),
            db_1.prisma.block.findFirst({
                where: {
                    OR: [
                        { blockerId: callerId, blockedId: calleeId },
                        { blockerId: calleeId, blockedId: callerId },
                    ],
                },
                select: { blockerId: true },
            }),
        ]);
        if (!actor ||
            !recipient ||
            actor.isDeactivated ||
            recipient.isDeactivated ||
            block) {
            return;
        }
        const notification = await db_1.prisma.notification.create({
            data: {
                recipientId: calleeId,
                actorId: callerId,
                type: "MISSED_CALL",
                message: callType,
            },
            select: { id: true },
        });
        await (0, notifications_1.emitNotification)(io, notification.id);
    }
    catch (err) {
        console.error("notifyMissedCall error", err);
    }
}
//# sourceMappingURL=calls.js.map