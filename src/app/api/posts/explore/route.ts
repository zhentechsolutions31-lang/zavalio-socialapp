import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { buildVisiblePostWhere } from "@/src/lib/post-access";
import { parsePaginationParams } from "@/src/lib/utils";

// GET /api/posts/explore — public posts ranked by engagement
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;

  const searchParams = new URL(req.url).searchParams;
  const { cursor, limit } = parsePaginationParams(searchParams);
  const mediaOnly = searchParams.get("mediaOnly") === "1";
  const postVisibility = await buildVisiblePostWhere(viewerId, {
    includePrivate: false,
    includeMuted: true,
  });

  const candidates = await prisma.post.findMany({
    where: {
      ...postVisibility,
      ...(mediaOnly ? { media: { some: {} } } : {}),
    },
    select: {
      id: true,
      createdAt: true,
      _count: { select: { likes: true, comments: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const now = Date.now();
  const scoreOf = (post: (typeof candidates)[number]) => {
    const ageHours = (now - post.createdAt.getTime()) / 3_600_000;
    return (post._count.likes * 2 + post._count.comments) / (ageHours + 1);
  };
  const ranked = [...candidates].sort(
    (a, b) =>
      scoreOf(b) - scoreOf(a) ||
      b.createdAt.getTime() - a.createdAt.getTime() ||
      b.id.localeCompare(a.id),
  );

  const cursorIndex = cursor
    ? ranked.findIndex((post) => post.id === cursor)
    : -1;
  const start = cursor
    ? cursorIndex === -1
      ? ranked.length
      : cursorIndex + 1
    : 0;
  const page = ranked.slice(start, start + limit + 1);
  const hasMore = page.length > limit;
  const kept = hasMore ? page.slice(0, limit) : page;
  const nextCursor = hasMore ? kept[kept.length - 1].id : null;

  if (kept.length === 0) {
    return NextResponse.json({ items: [], nextCursor: null });
  }

  const posts = await prisma.post.findMany({
    where: { id: { in: kept.map((post) => post.id) } },
    include: buildPostInclude(viewerId),
  });
  const postsById = new Map(posts.map((post) => [post.id, post]));

  return NextResponse.json({
    items: kept.flatMap(({ id }) => {
      const post = postsById.get(id);
      return post ? [serializePost(post, viewerId)] : [];
    }),
    nextCursor,
  });
}
