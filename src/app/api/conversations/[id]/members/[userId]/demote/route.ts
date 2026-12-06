import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  emitConversationUpdate,
  messageInclude,
  serializeMessage,
} from "@/src/lib/chat";
import { changeMemberRole, ChatAdminError } from "@/src/lib/chat-admin";
import { emitSocketEvent } from "@/src/lib/realtime";

type Params = { params: Promise<{ id: string; userId: string }> };

// POST /api/conversations/[id]/members/[userId]/demote
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id, userId } = await params;
  try {
    const messageId = await changeMemberRole(
      id,
      session.user.id,
      userId,
      "MEMBER",
    );
    if (messageId) {
      const message = await prisma.message.findUniqueOrThrow({
        where: { id: messageId },
        include: messageInclude,
      });
      emitSocketEvent(
        `conversation:${id}`,
        "message:new",
        serializeMessage(message),
      );
      await emitConversationUpdate(id);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ChatAdminError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json({ error: "Validation error" }, { status: 400 });
  }
}
