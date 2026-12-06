import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  emitConversationUpdate,
  findMembership,
  lockConversation,
  messageInclude,
  serializeMessage,
} from "@/src/lib/chat";
import { emitSocketEvent } from "@/src/lib/realtime";

type Params = { params: Promise<{ id: string; userId: string }> };

// DELETE /api/conversations/[id]/members/[userId] — remove a member or leave.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id, userId: targetId } = await params;
  const access = await findMembership(id, viewerId);
  if (
    !access ||
    (targetId !== viewerId && access.participant.role !== "ADMIN")
  ) {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 },
    );
  }

  const messageId = await prisma
    .$transaction(async (tx) => {
      await lockConversation(tx, id);
      const actor = await tx.conversationParticipant.findUnique({
        where: {
          conversationId_userId: { conversationId: id, userId: viewerId },
        },
        include: { user: { select: { name: true } } },
      });
      const target = await tx.conversationParticipant.findUnique({
        where: {
          conversationId_userId: { conversationId: id, userId: targetId },
        },
        include: { user: { select: { name: true } } },
      });
      if (
        !actor ||
        actor.leftAt ||
        !target ||
        target.leftAt ||
        (targetId !== viewerId && actor.role !== "ADMIN")
      ) {
        throw new Error("VALIDATION");
      }

      await tx.conversationParticipant.update({
        where: {
          conversationId_userId: { conversationId: id, userId: targetId },
        },
        data: { leftAt: new Date() },
      });

      if (actor.role === "ADMIN" && targetId === viewerId) {
        const remainingAdmin = await tx.conversationParticipant.findFirst({
          where: { conversationId: id, leftAt: null, role: "ADMIN" },
          select: { userId: true },
        });
        if (!remainingAdmin) {
          const nextAdmin = await tx.conversationParticipant.findFirst({
            where: { conversationId: id, leftAt: null },
            orderBy: { joinedAt: "asc" },
            select: { userId: true },
          });
          if (nextAdmin) {
            await tx.conversationParticipant.update({
              where: {
                conversationId_userId: {
                  conversationId: id,
                  userId: nextAdmin.userId,
                },
              },
              data: { role: "ADMIN" },
            });
          }
        }
      }

      const message = await tx.message.create({
        data: {
          conversationId: id,
          senderId: viewerId,
          type: "SYSTEM",
          body:
            targetId === viewerId
              ? `${target.user.name} left the group`
              : `${actor.user.name} removed ${target.user.name}`,
          clientTempId: `system-${crypto.randomUUID()}`,
        },
        select: { id: true, createdAt: true },
      });
      await tx.conversation.update({
        where: { id },
        data: { lastMessageAt: message.createdAt },
      });
      return message.id;
    })
    .catch((error: unknown) => {
      const code = error instanceof Error ? error.message : "VALIDATION";
      return NextResponse.json(
        { error: code },
        { status: code === "VALIDATION" ? 400 : 403 },
      );
    });
  if (messageId instanceof NextResponse) return messageId;

  const message = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
    include: messageInclude,
  });
  const dto = serializeMessage(message);
  emitSocketEvent(`conversation:${id}`, "message:new", dto);
  emitSocketEvent(`user:${targetId}`, "conversation:membership", {
    userId: targetId,
    conversationId: id,
    active: false,
  });
  emitSocketEvent(`user:${targetId}`, "conversation:removed", {
    conversationId: id,
  });
  await emitConversationUpdate(id);
  return NextResponse.json({ ok: true });
}
