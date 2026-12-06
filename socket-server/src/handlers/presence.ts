import { Server, Socket } from "socket.io";
import { prisma } from "../lib/db";

// In-memory presence: userId → Set of socketIds
export const onlineUsers = new Map<string, Set<string>>();

export function registerPresenceHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.userId as string;

  // ── Connect: mark online ───────────────────────────────────────────────────
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId)!.add(socket.id);

  // Broadcast to all users who share a conversation with this user
  broadcastPresence(io, socket, userId, true, null);

  // ── Disconnect: mark offline if no more sockets ────────────────────────────
  socket.on("disconnect", async () => {
    const sockets = onlineUsers.get(userId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(userId);
        try {
          const lastSeenAt = new Date();
          const user = await prisma.user.update({
            where: { id: userId },
            data: { lastSeenAt },
            select: { showLastSeen: true },
          });
          await broadcastPresence(
            io,
            socket,
            userId,
            false,
            user.showLastSeen ? lastSeenAt.toISOString() : null,
          );
        } catch (error) {
          console.error("presence disconnect error", error);
        }
      }
    }
  });

  // ── presence:query ─────────────────────────────────────────────────────────
  socket.on(
    "presence:query",
    async (
      { userIds }: { userIds: string[] },
      callback: (
        result: Record<string, { online: boolean; lastSeenAt: string | null }>,
      ) => void,
    ) => {
      if (!Array.isArray(userIds) || userIds.length > 100) return;
      const ids = [...new Set(userIds.filter((id) => typeof id === "string"))];
      const users = await prisma.user.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          lastSeenAt: true,
          showLastSeen: true,
          isDeactivated: true,
        },
      });

      const result: Record<
        string,
        { online: boolean; lastSeenAt: string | null }
      > = {};
      for (const u of users) {
        result[u.id] = {
          online: !u.isDeactivated && onlineUsers.has(u.id),
          lastSeenAt:
            u.showLastSeen && !u.isDeactivated
              ? (u.lastSeenAt?.toISOString() ?? null)
              : null,
        };
      }
      callback(result);
    },
  );
}

async function broadcastPresence(
  io: Server,
  socket: Socket,
  userId: string,
  online: boolean,
  lastSeenAt: string | null,
): Promise<void> {
  // Find all conversation rooms this user belongs to, then broadcast to those rooms
  const participations = await prisma.conversationParticipant.findMany({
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

export function isOnline(userId: string): boolean {
  return (onlineUsers.get(userId)?.size ?? 0) > 0;
}
