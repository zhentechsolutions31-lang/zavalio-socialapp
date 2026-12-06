import "dotenv/config";
import { createServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { verifyToken } from "./lib/auth";
import { prisma } from "./lib/db";
import { registerPresenceHandlers, onlineUsers } from "./handlers/presence";
import { registerChatHandlers } from "./handlers/chat";
import { registerCallHandlers } from "./handlers/calls";
import {
  registerNotificationHandlers,
  emitNotification,
  emitNotificationCount,
} from "./handlers/notifications";

const PORT = parseInt(process.env.SOCKET_PORT ?? "4000", 10);
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET;

if (!INTERNAL_API_SECRET) {
  throw new Error("INTERNAL_API_SECRET environment variable is required");
}

const httpServer = createServer();
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.NEXTAUTH_URL ?? "http://localhost:3000",
    credentials: true,
  },
});

// ─── Socket.IO auth middleware ────────────────────────────────────────────────

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error("UNAUTHORIZED"));
    }

    const userId = verifyToken(token);
    const user = await prisma.user.findUnique({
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
    const participations = await prisma.conversationParticipant.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true },
    });
    for (const { conversationId } of participations) {
      await socket.join(`conversation:${conversationId}`);
    }

    next();
  } catch {
    next(new Error("UNAUTHORIZED"));
  }
});

io.on("connection", (socket: Socket) => {
  const userId = socket.data.userId as string;
  console.log(`[socket] connected: userId=${userId} socketId=${socket.id}`);

  registerPresenceHandlers(io, socket);
  registerChatHandlers(io, socket);
  registerCallHandlers(io, socket);
  registerNotificationHandlers(io, socket);
  void emitNotificationCount(io, userId);

  socket.on("disconnect", (reason) => {
    console.log(
      `[socket] disconnected: userId=${userId} socketId=${socket.id} reason=${reason}`,
    );
  });
});

// ─── Internal HTTP API (Next.js API routes call this) ────────────────────────

httpServer.on("request", async (req, res) => {
  const url = req.url ?? "";

  // Health check
  if (url === "/health" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        onlineUsers: onlineUsers.size,
        uptime: process.uptime(),
      }),
    );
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
    for await (const chunk of req) body += chunk;
    try {
      const parsed = JSON.parse(body) as {
        room: string;
        event: string;
        payload: unknown;
      };
      if (!parsed.room || !parsed.event) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "MISSING_FIELDS" }));
        return;
      }

      // Special case: notification:new → look up the full DTO first
      if (
        parsed.event === "notification:new" &&
        (parsed.payload as { notificationId?: string })?.notificationId
      ) {
        const notificationId = (parsed.payload as { notificationId: string })
          .notificationId;
        await emitNotification(io, notificationId);
      } else if (parsed.event === "conversation:membership") {
        const requestedMembership = parsed.payload as {
          userId?: string;
          conversationId?: string;
          active?: boolean;
        };
        if (
          typeof requestedMembership.userId === "string" &&
          typeof requestedMembership.conversationId === "string"
        ) {
          const membership = await prisma.conversationParticipant.findUnique({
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
            await userRoom.socketsJoin(
              `conversation:${requestedMembership.conversationId}`,
            );
          } else {
            await userRoom.socketsLeave(
              `conversation:${requestedMembership.conversationId}`,
            );
          }
        }
        io.to(parsed.room).emit(parsed.event, parsed.payload);
      } else {
        io.to(parsed.room).emit(parsed.event, parsed.payload);
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "BAD_JSON" }));
    }
    return;
  }

  // Let Engine.IO handle Socket.IO transport requests.
  if (url.startsWith("/socket.io/")) return;

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "NOT_FOUND" }));
});

httpServer.listen(PORT, () => {
  console.log(`[socket-server] listening on :${PORT}`);
});
