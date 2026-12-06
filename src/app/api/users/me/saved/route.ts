import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { parsePaginationParams } from "@/src/lib/utils";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { buildVisiblePostWhere } from "@/src/lib/post-access";
import type { PostDTO } from "@/src/types";

// GET /api/users/me/saved — the logged-in user's saved posts
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const postVisibility = await buildVisiblePostWhere(viewerId);

  const saved = await prisma.savedPost.findMany({
    where: { userId: viewerId, post: postVisibility },
    take: limit + 1,
    ...(cursor
      ? {
          cursor: { postId_userId: { postId: cursor, userId: viewerId } },
          skip: 1,
        }
      : {}),
    orderBy: [{ createdAt: "desc" }, { postId: "desc" }],
    include: { post: { include: buildPostInclude(viewerId) } },
  });

  const hasMore = saved.length > limit;
  const kept = hasMore ? saved.slice(0, limit) : saved;
  const nextCursor = hasMore ? kept[kept.length - 1].postId : null;

  const items: PostDTO[] = kept.map((s) => serializePost(s.post, viewerId));

  return NextResponse.json({ items, nextCursor });
}
