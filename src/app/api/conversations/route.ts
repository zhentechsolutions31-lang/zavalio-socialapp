import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  canMessageUserTx,
  conversationInclude,
  serializeConversation,
} from "@/src/lib/chat";
import { lockUserPair } from "@/src/lib/social";
import { createConversationSchema } from "@/src/lib/validations";

// GET /api/conversations — active chats ordered by most recent message.
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const archived = new URL(req.url).searchParams.get("archived") === "true";

  const conversations = await prisma.conversation.findMany({
    where: {
      participants: {
        some: { userId: viewerId, leftAt: null, isArchived: archived },
      },
    },
    include: conversationInclude,
    orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
    take: 100,
  });

  const items = await Promise.all(
    conversations.map((conversation) =>
      serializeConversation(conversation, viewerId),
    ),
  );
  return NextResponse.json({ items });
}

// POST /api/conversations — atomically get or create a direct conversation.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createConversationSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }
  const otherUserId = parsed.data.userId;
  if (otherUserId === viewerId) {
    return NextResponse.json(
      { error: "Cannot chat with yourself" },
      { status: 400 },
    );
  }

  const conversationId = await prisma
    .$transaction(async (tx) => {
      await lockUserPair(tx, viewerId, otherUserId);
      if (!(await canMessageUserTx(tx, viewerId, otherUserId))) {
        throw new Error("BLOCKED");
      }

      const candidates = await tx.conversation.findMany({
        where: {
          isGroup: false,
          participants: {
            some: {
              userId: { in: [viewerId, otherUserId] },
              leftAt: null,
            },
          },
        },
        include: {
          participants: { where: { leftAt: null }, select: { userId: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      });
      const existing = candidates.find(
        (conversation) =>
          conversation.participants.length === 2 &&
          conversation.participants.every((participant) =>
            [viewerId, otherUserId].includes(participant.userId),
          ),
      );
      if (existing) {
        await tx.conversationParticipant.update({
          where: {
            conversationId_userId: {
              conversationId: existing.id,
              userId: viewerId,
            },
          },
          data: { leftAt: null, isArchived: false },
        });
        return existing.id;
      }

      const conversation = await tx.conversation.create({
        data: {
          participants: {
            create: [{ userId: viewerId }, { userId: otherUserId }],
          },
        },
        select: { id: true },
      });
      return conversation.id;
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "BLOCKED") {
        return null;
      }
      throw error;
    });

  if (!conversationId) {
    return NextResponse.json(
      { error: "User is unavailable or cannot receive messages from you" },
      { status: 403 },
    );
  }

  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: conversationInclude,
  });
  return NextResponse.json(
    { conversation: await serializeConversation(conversation, viewerId) },
    { status: 201 },
  );
}
