import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { parsePaginationParams } from "@/src/lib/utils";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { buildVisiblePostWhere } from "@/src/lib/post-access";
import type { PostDTO } from "@/src/types";

type Params = { params: Promise<{ tag: string }> };

// GET /api/hashtags/[tag] — posts tagged with a hashtag (viewer optional)
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { tag: rawTag } = await params;
  const tag = rawTag.toLowerCase().replace(/^#/, "");
  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );

  const hashtag = await prisma.hashtag.findUnique({
    where: { tag },
    select: { id: true },
  });
  if (!hashtag) {
    return NextResponse.json({
      tag,
      postsCount: 0,
      items: [],
      nextCursor: null,
    });
  }

  const postVisibility = await buildVisiblePostWhere(viewerId, {
    includeMuted: true,
  });
  const where: Prisma.PostHashtagWhereInput = {
    hashtagId: hashtag.id,
    post: postVisibility,
  };

  const [links, postsCount] = await Promise.all([
    prisma.postHashtag.findMany({
      where,
      take: limit + 1,
      ...(cursor
        ? {
            cursor: {
              postId_hashtagId: { postId: cursor, hashtagId: hashtag.id },
            },
            skip: 1,
          }
        : {}),
      orderBy: [{ post: { createdAt: "desc" } }, { postId: "desc" }],
      include: { post: { include: buildPostInclude(viewerId) } },
    }),
    prisma.postHashtag.count({ where }),
  ]);

  const hasMore = links.length > limit;
  const kept = hasMore ? links.slice(0, limit) : links;
  const nextCursor = hasMore ? kept[kept.length - 1].postId : null;

  const items: PostDTO[] = kept.map((l) => serializePost(l.post, viewerId));

  return NextResponse.json({ tag, postsCount, items, nextCursor });
}
