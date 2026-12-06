import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { canViewStory } from "@/src/lib/stories";
import {
  canMessageUserTx,
  emitConversationUpdate,
  messageInclude,
  serializeMessage,
} from "@/src/lib/chat";
import { lockUserPair } from "@/src/lib/social";
import { notify } from "@/src/lib/notify";
import { emitSocketEvent } from "@/src/lib/realtime";
import { SOCKET_EVENTS } from "@/src/lib/constants";

type Params = { params: Promise<{ id: string }> };

const replySchema = z.object({ body: z.string().trim().min(1).max(1000) });

// POST /api/stories/[id]/reply — send a story reply as a chat message.
//
// The reply is delivered as two chat messages (docs/02 §H): first the story
// media itself, then a TEXT message quoting the reply. The story author also
// receives a STORY_REPLY notification linking back to the conversation.
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = replySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }
  const body = parsed.data.body;

  const story = await prisma.story.findUnique({
    where: { id },
    select: {
      id: true,
      authorId: true,
      mediaUrl: true,
      mediaType: true,
      expiresAt: true,
    },
  });
  if (
    !story ||
    story.authorId === viewerId ||
    !(await canViewStory(viewerId, story))
  ) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }

  const result = await prisma
    .$transaction(async (tx) => {
      await lockUserPair(tx, viewerId, story.authorId);
      if (!(await canMessageUserTx(tx, viewerId, story.authorId))) {
        throw new Error("BLOCKED");
      }

      const candidates = await tx.conversation.findMany({
        where: {
          isGroup: false,
          participants: {
            some: {
              userId: { in: [viewerId, story.authorId] },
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
            [viewerId, story.authorId].includes(participant.userId),
          ),
      );

      let conversationId: string;
      if (existing) {
        conversationId = existing.id;
        await tx.conversationParticipant.update({
          where: {
            conversationId_userId: { conversationId, userId: viewerId },
          },
          data: { leftAt: null, isArchived: false },
        });
      } else {
        const conversation = await tx.conversation.create({
          data: {
            participants: {
              create: [{ userId: viewerId }, { userId: story.authorId }],
            },
          },
          select: { id: true },
        });
        conversationId = conversation.id;
      }

      const mediaMessage = await tx.message.create({
        data: {
          conversationId,
          senderId: viewerId,
          type: story.mediaType,
          mediaUrl: story.mediaUrl,
          mediaName: story.mediaType === "VIDEO" ? "story-video" : "story-photo",
        },
        select: { id: true },
      });
      const textMessage = await tx.message.create({
        data: {
          conversationId,
          senderId: viewerId,
          type: "TEXT",
          body: `Replied to your story: ${body}`,
        },
        select: { id: true, createdAt: true },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: textMessage.createdAt },
      });

      return {
        conversationId,
        mediaMessageId: mediaMessage.id,
        textMessageId: textMessage.id,
      };
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "BLOCKED") return null;
      throw error;
    });

  if (!result) {
    return NextResponse.json(
      { error: "User is unavailable or cannot receive messages from you" },
      { status: 403 },
    );
  }

  await notify({
    recipientId: story.authorId,
    actorId: viewerId,
    type: "STORY_REPLY",
    conversationId: result.conversationId,
    messageId: result.textMessageId,
    message: body.slice(0, 255),
  });

  const [mediaMessage, textMessage] = await Promise.all([
    prisma.message.findUniqueOrThrow({
      where: { id: result.mediaMessageId },
      include: messageInclude,
    }),
    prisma.message.findUniqueOrThrow({
      where: { id: result.textMessageId },
      include: messageInclude,
    }),
  ]);
  const mediaDto = serializeMessage(mediaMessage);
  const textDto = serializeMessage(textMessage);
  for (const userId of [viewerId, story.authorId]) {
    emitSocketEvent(`user:${userId}`, SOCKET_EVENTS.MESSAGE_NEW, mediaDto);
    emitSocketEvent(`user:${userId}`, SOCKET_EVENTS.MESSAGE_NEW, textDto);
  }
  await emitConversationUpdate(result.conversationId);

  return NextResponse.json(
    { ok: true, conversationId: result.conversationId },
    { status: 201 },
  );
}
