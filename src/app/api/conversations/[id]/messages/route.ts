import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  findMembership,
  messageInclude,
  serializeMessage,
  visibleMessageWhere,
} from "@/src/lib/chat";
import { parsePaginationParams } from "@/src/lib/utils";

type Params = { params: Promise<{ id: string }> };

// GET /api/conversations/[id]/messages — newest-first cursor history.
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const access = await findMembership(id, session.user.id);
  if (!access) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const searchParams = new URL(req.url).searchParams;
  const requestedIds = searchParams.getAll("id");
  if (requestedIds.length > 0) {
    if (requestedIds.length > 100) {
      return NextResponse.json(
        { error: "Too many message ids" },
        { status: 400 },
      );
    }
    const synced = await prisma.message.findMany({
      where: {
        id: { in: [...new Set(requestedIds)] },
        conversationId: id,
        ...visibleMessageWhere(access.participant),
      },
      include: messageInclude,
    });
    return NextResponse.json({
      items: synced.map((message) =>
        serializeMessage(message, access.participant),
      ),
      nextCursor: null,
      nextAfterId: null,
      firstUnreadMessageId: null,
      lastReadAt: access.participant.lastReadAt?.toISOString() ?? null,
    });
  }

  const afterId = searchParams.get("afterId");
  const anchor = afterId
    ? await prisma.message.findFirst({
        where: {
          id: afterId,
          conversationId: id,
          ...visibleMessageWhere(access.participant),
        },
        select: { createdAt: true },
      })
    : null;
  if (afterId && !anchor) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }
  const messages = await prisma.message.findMany({
    where: {
      conversationId: id,
      ...visibleMessageWhere(access.participant),
      ...(anchor
        ? {
            OR: [
              { createdAt: { gt: anchor.createdAt } },
              { createdAt: anchor.createdAt, id: { gt: afterId! } },
            ],
          }
        : {}),
    },
    orderBy: [
      { createdAt: anchor ? "asc" : "desc" },
      { id: anchor ? "asc" : "desc" },
    ],
    take: limit + 1,
    ...(cursor && !anchor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: messageInclude,
  });
  const hasMore = messages.length > limit;
  const kept = hasMore ? messages.slice(0, limit) : messages;
  const firstUnread = await prisma.message.findFirst({
    where: {
      conversationId: id,
      ...visibleMessageWhere(access.participant),
      senderId: { not: session.user.id },
      reads: { none: { userId: session.user.id } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });

  return NextResponse.json({
    items: kept.map((message) => serializeMessage(message, access.participant)),
    nextCursor: !anchor && hasMore ? kept[kept.length - 1].id : null,
    nextAfterId: anchor && hasMore ? kept[kept.length - 1].id : null,
    firstUnreadMessageId: firstUnread?.id ?? null,
    lastReadAt: access.participant.lastReadAt?.toISOString() ?? null,
  });
}
