import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  findMembership,
  lockConversation,
  messageInclude,
  serializeMessage,
} from "@/src/lib/chat";
import { lockUserPair } from "@/src/lib/social";
import { emitSocketEvent } from "@/src/lib/realtime";

type Params = { params: Promise<{ id: string; messageId: string }> };

// DELETE /api/conversations/[id]/messages/[messageId] — REST fallback for deletes.
export async function DELETE(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id, messageId } = await params;
  const access = await findMembership(id, viewerId);
  if (!access) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  const scope =
    new URL(req.url).searchParams.get("scope") === "everyone"
      ? "everyone"
      : "me";
  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: id },
  });
  if (!message) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }

  if (scope === "me") {
    await prisma.deletedMessage.upsert({
      where: { messageId_userId: { messageId, userId: viewerId } },
      create: { messageId, userId: viewerId },
      update: {},
    });
    emitSocketEvent(`user:${viewerId}`, "message:deleted-for-me", {
      messageId,
      conversationId: id,
    });
    return NextResponse.json({ ok: true });
  }

  if (
    message.senderId !== viewerId ||
    Date.now() - message.createdAt.getTime() > 60 * 60 * 1000
  ) {
    return NextResponse.json(
      { error: "Cannot delete this message" },
      { status: 403 },
    );
  }
  const updated = await prisma
    .$transaction(async (tx) => {
      await lockConversation(tx, id);
      const current = await tx.message.findUnique({
        where: { id: messageId },
        select: { senderId: true, createdAt: true },
      });
      if (
        !current ||
        current.senderId !== viewerId ||
        Date.now() - current.createdAt.getTime() > 60 * 60 * 1000
      ) {
        throw new Error("CANNOT_DELETE");
      }
      const participants = await tx.conversationParticipant.findMany({
        where: { conversationId: id, leftAt: null },
        select: { userId: true },
      });
      for (const participant of participants) {
        await lockUserPair(tx, viewerId, participant.userId);
      }
      await tx.notification.deleteMany({
        where: { messageId, type: "NEW_MESSAGE" },
      });
      return tx.message.update({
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
        include: messageInclude,
      });
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "CANNOT_DELETE") {
        return null;
      }
      throw error;
    });
  if (!updated) {
    return NextResponse.json(
      { error: "Cannot delete this message" },
      { status: 403 },
    );
  }
  emitSocketEvent(
    `conversation:${id}`,
    "message:updated",
    serializeMessage(updated, access.participant),
  );
  return NextResponse.json({ ok: true });
}
