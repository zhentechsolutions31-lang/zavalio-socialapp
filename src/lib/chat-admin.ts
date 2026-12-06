import "server-only";
import { prisma } from "@/src/lib/prisma";
import { lockConversation } from "@/src/lib/chat";

export class ChatAdminError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ChatAdminError";
  }
}

export async function changeMemberRole(
  conversationId: string,
  actorId: string,
  targetId: string,
  role: "ADMIN" | "MEMBER",
): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await lockConversation(tx, conversationId);
    const [conversation, actor, target] = await Promise.all([
      tx.conversation.findUnique({
        where: { id: conversationId },
        select: { isGroup: true },
      }),
      tx.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId: actorId } },
        include: { user: { select: { name: true } } },
      }),
      tx.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetId } },
        include: { user: { select: { name: true } } },
      }),
    ]);
    if (
      !conversation?.isGroup ||
      !actor ||
      actor.leftAt ||
      actor.role !== "ADMIN" ||
      !target ||
      target.leftAt ||
      targetId === actorId
    ) {
      throw new ChatAdminError("Admin access required", 403);
    }
    if (target.role === role) return null;

    if (role === "MEMBER" && target.role === "ADMIN") {
      const admins = await tx.conversationParticipant.count({
        where: { conversationId, leftAt: null, role: "ADMIN" },
      });
      if (admins <= 1) {
        throw new ChatAdminError("A group must retain an admin", 400);
      }
    }

    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: targetId } },
      data: { role },
    });
    const message = await tx.message.create({
      data: {
        conversationId,
        senderId: actorId,
        type: "SYSTEM",
        body:
          role === "ADMIN"
            ? `${actor.user.name} made ${target.user.name} an admin`
            : `${actor.user.name} removed admin rights from ${target.user.name}`,
        clientTempId: `system-${crypto.randomUUID()}`,
      },
      select: { id: true, createdAt: true },
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: message.createdAt },
    });
    return message.id;
  });
}
