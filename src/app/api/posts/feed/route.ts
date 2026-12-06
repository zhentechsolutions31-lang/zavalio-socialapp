import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { getHiddenUserIds } from "@/src/lib/visibility";
import { parsePaginationParams } from "@/src/lib/utils";

// GET /api/posts/feed — home feed of the viewer + who they follow
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );

  const [hidden, following] = await Promise.all([
    getHiddenUserIds(viewerId),
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
  ]);

  const followingIds = following.map((f) => f.followingId);

  const posts = await prisma.post.findMany({
    where: {
      authorId: { in: [viewerId, ...followingIds], notIn: hidden },
      author: { isDeactivated: false },
    },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: buildPostInclude(viewerId),
  });

  const hasMore = posts.length > limit;
  const items = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  return NextResponse.json({
    items: items.map((p) => serializePost(p, viewerId)),
    nextCursor,
  });
}
