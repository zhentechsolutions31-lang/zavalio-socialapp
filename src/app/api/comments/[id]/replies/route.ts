import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildCommentInclude, serializeComment } from "@/src/lib/posts";
import {
  buildVisibleCommentWhere,
  findViewableComment,
} from "@/src/lib/post-access";
import { parsePaginationParams } from "@/src/lib/utils";

type Params = { params: Promise<{ id: string }> };

// GET /api/comments/[id]/replies — replies to a comment (ascending)
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { id } = await params;

  const comment = await findViewableComment(id, viewerId);
  if (!comment) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const commentVisibility = await buildVisibleCommentWhere(viewerId);

  const replies = await prisma.comment.findMany({
    where: { parentId: id, ...commentVisibility },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: buildCommentInclude(viewerId),
  });

  const hasMore = replies.length > limit;
  const kept = hasMore ? replies.slice(0, limit) : replies;
  const nextCursor = hasMore ? kept[kept.length - 1].id : null;

  return NextResponse.json({
    items: kept.map((reply) => serializeComment(reply, viewerId)),
    nextCursor,
  });
}
