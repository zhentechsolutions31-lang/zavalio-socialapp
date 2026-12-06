import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { emitSocketEvent } from "@/src/lib/realtime";
import {
  findMembership,
  lockConversation,
  visibleMessageWhere,
} from "@/src/lib/chat";

type Params = { params: Promise<{ id: string }> };

// POST /api/conversations/[id]/read — mark all currently visible messages read.
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;
  const access = await findMembership(id, viewerId);
  if (!access) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }

  const latest = await prisma.message.findFirst({
    where: { conversationId: id, ...visibleMessageWhere(access.participant) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, createdAt: true },
  });
  if (!latest) {
    return NextResponse.json({ ok: true, readCount: 0 });
  }

  const now = new Date();
  const messages = await prisma.$transaction(async (tx) => {
    await lockConversation(tx, id);
    const participant = await tx.conversationParticipant.findUnique({
      where: {
        conversationId_userId: { conversationId: id, userId: viewerId },
      },
    });
    if (!participant || participant.leftAt) throw new Error("NOT_A_MEMBER");
    const lastRead = await tx.messageRead.findFirst({
      where: { userId: viewerId, message: { conversationId: id } },
      orderBy: [
        { message: { createdAt: "desc" } },
        { message: { id: "desc" } },
      ],
      select: { message: { select: { id: true, createdAt: true } } },
    });
    if (
      lastRead &&
      (lastRead.message.createdAt > latest.createdAt ||
        (lastRead.message.createdAt.getTime() === latest.createdAt.getTime() &&
          lastRead.message.id >= latest.id))
    ) {
      return [];
    }
    const unread = await tx.message.findMany({
      where: {
        conversationId: id,
        ...visibleMessageWhere(participant),
        senderId: { not: viewerId },
        reads: { none: { userId: viewerId } },
        OR: [
          { createdAt: { lt: latest.createdAt } },
          { createdAt: latest.createdAt, id: { lte: latest.id } },
        ],
      },
      select: { id: true },
    });
    if (unread.length > 0) {
      await tx.messageRead.createMany({
        data: unread.map((message) => ({
          messageId: message.id,
          userId: viewerId,
          readAt: now,
        })),
        skipDuplicates: true,
      });
    }
    await tx.conversationParticipant.update({
      where: {
        conversationId_userId: { conversationId: id, userId: viewerId },
      },
      data: { lastReadAt: latest.createdAt },
    });
    return unread;
  });

  emitSocketEvent(`conversation:${id}`, "message:seen", {
    conversationId: id,
    userId: viewerId,
    upToMessageId: latest.id,
  });
  emitSocketEvent(`user:${viewerId}`, "chatlist:refresh", {
    conversationId: id,
  });
  return NextResponse.json({ ok: true, readCount: messages.length });
}
