"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const http_1 = require("http");
const socket_io_1 = require("socket.io");
const auth_1 = require("./lib/auth");
const db_1 = require("./lib/db");
const presence_1 = require("./handlers/presence");
const chat_1 = require("./handlers/chat");
const calls_1 = require("./handlers/calls");
const notifications_1 = require("./handlers/notifications");
const PORT = parseInt(process.env.SOCKET_PORT ?? "4000", 10);
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET;
if (!INTERNAL_API_SECRET) {
    throw new Error("INTERNAL_API_SECRET environment variable is required");
}
const httpServer = (0, http_1.createServer)();
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: process.env.NEXTAUTH_URL ?? "http://localhost:3000",
        credentials: true,
    },
});
// ─── Socket.IO auth middleware ────────────────────────────────────────────────
io.use(async (socket, next) => {
    try {
        const token = socket.handshake.auth?.token;
        if (!token) {
            return next(new Error("UNAUTHORIZED"));
        }
        const userId = (0, auth_1.verifyToken)(token);
        const user = await db_1.prisma.user.findUnique({
            where: { id: userId },
            select: { name: true, isDeactivated: true },
        });
        if (!user || user.isDeactivated) {
            return next(new Error("UNAUTHORIZED"));
        }
        socket.data.userId = userId;
        socket.data.userName = user.name;
        // Join personal room for notifications + calls
        await socket.join(`user:${userId}`);
        // Join all conversation rooms the user belongs to
        const participations = await db_1.prisma.conversationParticipant.findMany({
            where: { userId, leftAt: null },
            select: { conversationId: true },
        });
        for (const { conversationId } of participations) {
            await socket.join(`conversation:${conversationId}`);
        }
        next();
    }
    catch {
        next(new Error("UNAUTHORIZED"));
    }
});
io.on("connection", (socket) => {
    const userId = socket.data.userId;
    console.log(`[socket] connected: userId=${userId} socketId=${socket.id}`);
    (0, presence_1.registerPresenceHandlers)(io, socket);
    (0, chat_1.registerChatHandlers)(io, socket);
    (0, calls_1.registerCallHandlers)(io, socket);
    (0, notifications_1.registerNotificationHandlers)(io, socket);
    void (0, notifications_1.emitNotificationCount)(io, userId);
    socket.on("disconnect", (reason) => {
        console.log(`[socket] disconnected: userId=${userId} socketId=${socket.id} reason=${reason}`);
    });
});
// ─── Internal HTTP API (Next.js API routes call this) ────────────────────────
httpServer.on("request", async (req, res) => {
    const url = req.url ?? "";
    // Health check
    if (url === "/health" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
            status: "ok",
            onlineUsers: presence_1.onlineUsers.size,
            uptime: process.uptime(),
        }));
        return;
    }
    // Internal emit endpoint — guarded by shared secret
    if (url === "/internal/emit" && req.method === "POST") {
        if (req.headers["x-internal-secret"] !== INTERNAL_API_SECRET) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "UNAUTHORIZED" }));
            return;
        }
        let body = "";
        for await (const chunk of req)
            body += chunk;
        try {
            const parsed = JSON.parse(body);
            if (!parsed.room || !parsed.event) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ error: "MISSING_FIELDS" }));
                return;
            }
            // Special case: notification:new → look up the full DTO first
            if (parsed.event === "notification:new" &&
                parsed.payload?.notificationId) {
                const notificationId = parsed.payload
                    .notificationId;
                await (0, notifications_1.emitNotification)(io, notificationId);
            }
            else if (parsed.event === "conversation:membership") {
                const requestedMembership = parsed.payload;
                if (typeof requestedMembership.userId === "string" &&
                    typeof requestedMembership.conversationId === "string") {
                    const membership = await db_1.prisma.conversationParticipant.findUnique({
                        where: {
                            conversationId_userId: {
                                conversationId: requestedMembership.conversationId,
                                userId: requestedMembership.userId,
                            },
                        },
                        select: { leftAt: true },
                    });
                    const userRoom = io.in(`user:${requestedMembership.userId}`);
                    if (membership && !membership.leftAt) {
                        await userRoom.socketsJoin(`conversation:${requestedMembership.conversationId}`);
                    }
                    else {
                        await userRoom.socketsLeave(`conversation:${requestedMembership.conversationId}`);
                    }
                }
                io.to(parsed.room).emit(parsed.event, parsed.payload);
            }
            else {
                io.to(parsed.room).emit(parsed.event, parsed.payload);
            }
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true }));
        }
        catch {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "BAD_JSON" }));
        }
        return;
    }
    // Let Engine.IO handle Socket.IO transport requests.
    if (url.startsWith("/socket.io/"))
        return;
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "NOT_FOUND" }));
});
httpServer.listen(PORT, () => {
    console.log(`[socket-server] listening on :${PORT}`);
});
//# sourceMappingURL=index.js.map