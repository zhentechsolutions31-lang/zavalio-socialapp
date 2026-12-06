"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onlineUsers = void 0;
exports.registerPresenceHandlers = registerPresenceHandlers;
exports.isOnline = isOnline;
const db_1 = require("../lib/db");
// In-memory presence: userId → Set of socketIds
exports.onlineUsers = new Map();
function registerPresenceHandlers(io, socket) {
    const userId = socket.data.userId;
    // ── Connect: mark online ───────────────────────────────────────────────────
    if (!exports.onlineUsers.has(userId)) {
        exports.onlineUsers.set(userId, new Set());
    }
    exports.onlineUsers.get(userId).add(socket.id);
    // Broadcast to all users who share a conversation with this user
    broadcastPresence(io, socket, userId, true, null);
    // ── Disconnect: mark offline if no more sockets ────────────────────────────
    socket.on("disconnect", async () => {
        const sockets = exports.onlineUsers.get(userId);
        if (sockets) {
            sockets.delete(socket.id);
            if (sockets.size === 0) {
                exports.onlineUsers.delete(userId);
                try {
                    const lastSeenAt = new Date();
                    const user = await db_1.prisma.user.update({
                        where: { id: userId },
                        data: { lastSeenAt },
                        select: { showLastSeen: true },
                    });
                    await broadcastPresence(io, socket, userId, false, user.showLastSeen ? lastSeenAt.toISOString() : null);
                }
                catch (error) {
                    console.error("presence disconnect error", error);
                }
            }
        }
    });
    // ── presence:query ─────────────────────────────────────────────────────────
    socket.on("presence:query", async ({ userIds }, callback) => {
        if (!Array.isArray(userIds) || userIds.length > 100)
            return;
        const ids = [...new Set(userIds.filter((id) => typeof id === "string"))];
        const users = await db_1.prisma.user.findMany({
            where: { id: { in: ids } },
            select: {
                id: true,
                lastSeenAt: true,
                showLastSeen: true,
                isDeactivated: true,
            },
        });
        const result = {};
        for (const u of users) {
            result[u.id] = {
                online: !u.isDeactivated && exports.onlineUsers.has(u.id),
                lastSeenAt: u.showLastSeen && !u.isDeactivated
                    ? (u.lastSeenAt?.toISOString() ?? null)
                    : null,
            };
        }
        callback(result);
    });
}
async function broadcastPresence(io, socket, userId, online, lastSeenAt) {
    // Find all conversation rooms this user belongs to, then broadcast to those rooms
    const participations = await db_1.prisma.conversationParticipant.findMany({
        where: { userId, leftAt: null },
        select: { conversationId: true },
    });
    const payload = { userId, online, lastSeenAt };
    for (const { conversationId } of participations) {
        socket
            .to(`conversation:${conversationId}`)
            .emit("presence:update", payload);
    }
}
function isOnline(userId) {
    return (exports.onlineUsers.get(userId)?.size ?? 0) > 0;
}
//# sourceMappingURL=presence.js.map