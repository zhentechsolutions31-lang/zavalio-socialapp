import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { parsePaginationParams } from "@/src/lib/utils";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { buildVisiblePostWhere } from "@/src/lib/post-access";
import type { PostDTO } from "@/src/types";

// GET /api/users/me/liked — posts the logged-in user has liked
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

  const likes = await prisma.postLike.findMany({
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

  const hasMore = likes.length > limit;
  const kept = hasMore ? likes.slice(0, limit) : likes;
  const nextCursor = hasMore ? kept[kept.length - 1].postId : null;

  const items: PostDTO[] = kept.map((like) =>
    serializePost(like.post, viewerId),
  );

  return NextResponse.json({ items, nextCursor });
}
