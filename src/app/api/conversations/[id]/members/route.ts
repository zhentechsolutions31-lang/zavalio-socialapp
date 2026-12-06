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
import { conversationMemberSchema } from "@/src/lib/validations";

type Params = { params: Promise<{ id: string }> };

// POST /api/conversations/[id]/members
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;
  const access = await findMembership(id, viewerId);
  if (!access || !access.isGroup || access.participant.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = conversationMemberSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid member" }, { status: 400 });
  }
  const targetId = parsed.data.userId;

  const messageId = await prisma
    .$transaction(async (tx) => {
      await lockConversation(tx, id);
      const admin = await tx.conversationParticipant.findUnique({
        where: {
          conversationId_userId: { conversationId: id, userId: viewerId },
        },
        include: { user: { select: { name: true } } },
      });
      const conversation = await tx.conversation.findUnique({
        where: { id },
        select: { isGroup: true },
      });
      if (
        !conversation?.isGroup ||
        !admin ||
        admin.leftAt ||
        admin.role !== "ADMIN"
      ) {
        throw new Error("FORBIDDEN");
      }
      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { id: true, name: true, isDeactivated: true },
      });
      if (!target || target.isDeactivated || targetId === viewerId) {
        throw new Error("INVALID_MEMBER");
      }
      const block = await tx.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: targetId },
            { blockerId: targetId, blockedId: viewerId },
          ],
        },
        select: { blockerId: true },
      });
      if (block) throw new Error("BLOCKED");

      const existing = await tx.conversationParticipant.findUnique({
        where: {
          conversationId_userId: { conversationId: id, userId: targetId },
        },
      });
      if (existing && !existing.leftAt) throw new Error("ALREADY_MEMBER");
      const memberCount = await tx.conversationParticipant.count({
        where: { conversationId: id, leftAt: null },
      });
      if (!existing && memberCount >= 50) throw new Error("GROUP_FULL");

      await tx.conversationParticipant.upsert({
        where: {
          conversationId_userId: { conversationId: id, userId: targetId },
        },
        create: { conversationId: id, userId: targetId, role: "MEMBER" },
        update: { leftAt: null, joinedAt: new Date(), role: "MEMBER" },
      });
      const message = await tx.message.create({
        data: {
          conversationId: id,
          senderId: viewerId,
          type: "SYSTEM",
          body: `${admin.user.name} added ${target.name}`,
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
      const status =
        code === "FORBIDDEN" ? 403 : code === "BLOCKED" ? 403 : 400;
      return NextResponse.json({ error: code }, { status });
    });
  if (messageId instanceof NextResponse) return messageId;

  const message = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
    include: messageInclude,
  });
  const dto = serializeMessage(message);
  emitSocketEvent(`conversation:${id}`, "message:new", dto);
  emitSocketEvent(`user:${targetId}`, "message:new", dto);
  emitSocketEvent(`user:${targetId}`, "conversation:membership", {
    userId: targetId,
    conversationId: id,
    active: true,
  });
  await emitConversationUpdate(id);
  return NextResponse.json({ ok: true }, { status: 201 });
}
