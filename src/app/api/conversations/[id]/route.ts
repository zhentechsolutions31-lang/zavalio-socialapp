import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";
import {
  conversationInclude,
  findMembership,
  lockConversation,
  serializeConversation,
} from "@/src/lib/chat";
import { emitSocketEvent } from "@/src/lib/realtime";
import { updateConversationSchema } from "@/src/lib/validations";

type Params = { params: Promise<{ id: string }> };

async function loadConversation(id: string, viewerId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: conversationInclude,
  });
  if (!conversation) return null;
  const membership = await findMembership(id, viewerId);
  if (!membership) return null;
  return {
    conversation,
    dto: await serializeConversation(conversation, viewerId),
  };
}

// GET /api/conversations/[id]
export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const result = await loadConversation(id, session.user.id);
  if (!result) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  return NextResponse.json({ conversation: result.dto });
}

// PATCH /api/conversations/[id] — group metadata or per-user list flags.
export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = updateConversationSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }
  const changes = parsed.data;
  const metadata = {
    ...(changes.name !== undefined ? { name: changes.name.trim() } : {}),
    ...(changes.photoUrl !== undefined ? { photoUrl: changes.photoUrl } : {}),
  };
  if (Object.keys(metadata).length > 0 && changes.photoUrl) {
    if (!isCloudinaryUrl(changes.photoUrl)) {
      return NextResponse.json(
        { error: "Invalid group photo" },
        { status: 400 },
      );
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await lockConversation(tx, id);
      const participant = await tx.conversationParticipant.findUnique({
        where: {
          conversationId_userId: { conversationId: id, userId: viewerId },
        },
        select: { leftAt: true, role: true },
      });
      if (!participant || participant.leftAt) {
        throw new Error("NOT_A_MEMBER");
      }
      if (Object.keys(metadata).length > 0) {
        const conversation = await tx.conversation.findUnique({
          where: { id },
          select: { isGroup: true },
        });
        if (!conversation?.isGroup || participant.role !== "ADMIN") {
          throw new Error("FORBIDDEN");
        }
        await tx.conversation.update({ where: { id }, data: metadata });
        if (changes.name !== undefined) {
          await tx.message.create({
            data: {
              conversationId: id,
              senderId: viewerId,
              type: "SYSTEM",
              body: `Group name changed to "${changes.name.trim()}"`,
              clientTempId: `system-${crypto.randomUUID()}`,
            },
          });
          const now = new Date();
          await tx.conversation.update({
            where: { id },
            data: { lastMessageAt: now },
          });
        }
      }
      const flags = {
        ...(changes.isMuted !== undefined ? { isMuted: changes.isMuted } : {}),
        ...(changes.isPinned !== undefined
          ? { isPinned: changes.isPinned }
          : {}),
        ...(changes.isArchived !== undefined
          ? { isArchived: changes.isArchived }
          : {}),
      };
      if (Object.keys(flags).length > 0) {
        await tx.conversationParticipant.update({
          where: {
            conversationId_userId: { conversationId: id, userId: viewerId },
          },
          data: flags,
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_A_MEMBER") {
      return NextResponse.json(
        { error: "Conversation not found" },
        { status: 404 },
      );
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Admin access required" },
        { status: 403 },
      );
    }
    throw error;
  }

  const result = await loadConversation(id, viewerId);
  if (!result) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  emitSocketEvent(`user:${viewerId}`, "conversation:updated", result.dto);
  return NextResponse.json({ conversation: result.dto });
}

// DELETE /api/conversations/[id] — clear this conversation for the caller only.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;
  const membership = await findMembership(id, viewerId);
  if (!membership) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  const now = new Date();
  await prisma.$transaction([
    prisma.conversationParticipant.update({
      where: {
        conversationId_userId: { conversationId: id, userId: viewerId },
      },
      data: { clearedAt: now, lastReadAt: now },
    }),
    prisma.deletedMessage.deleteMany({
      where: { userId: viewerId, message: { conversationId: id } },
    }),
  ]);
  emitSocketEvent(`user:${viewerId}`, "chatlist:update", {
    conversationId: id,
    lastMessage: null,
    unreadCount: 0,
  });
  return NextResponse.json({ ok: true });
}
