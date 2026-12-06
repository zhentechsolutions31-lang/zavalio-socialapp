import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { parsePaginationParams } from "@/src/lib/utils";
import { postAuthorSelect, serializeAuthor } from "@/src/lib/posts";
import { findViewablePost, getExcludedAuthorIds } from "@/src/lib/post-access";
import type { UserDTO } from "@/src/types";

type Params = { params: Promise<{ id: string }> };

// GET /api/posts/[id]/likes — who liked the post (viewer optional)
export async function GET(req: NextRequest, { params }: Params) {
  // Viewer is optional for this endpoint (no auth required).
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { id } = await params;
  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );

  const [post, hiddenAuthorIds] = await Promise.all([
    findViewablePost(id, viewerId),
    getExcludedAuthorIds(viewerId, false),
  ]);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const likes = await prisma.postLike.findMany({
    where: {
      postId: id,
      user: { isDeactivated: false },
      ...(hiddenAuthorIds.length > 0
        ? { userId: { notIn: hiddenAuthorIds } }
        : {}),
    },
    take: limit + 1,
    ...(cursor
      ? { cursor: { postId_userId: { postId: id, userId: cursor } }, skip: 1 }
      : {}),
    orderBy: [{ createdAt: "desc" }, { userId: "desc" }],
    include: { user: { select: postAuthorSelect } },
  });

  const hasMore = likes.length > limit;
  const kept = hasMore ? likes.slice(0, limit) : likes;
  const nextCursor = hasMore ? kept[kept.length - 1].userId : null;

  const items: UserDTO[] = kept.map((like) => serializeAuthor(like.user));

  return NextResponse.json({ items, nextCursor });
}
