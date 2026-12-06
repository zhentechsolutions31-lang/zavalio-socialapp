import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { canViewUserPosts } from "@/src/lib/visibility";
import { parsePaginationParams } from "@/src/lib/utils";

type Params = { params: Promise<{ username: string }> };

// GET /api/users/[username]/posts — a user's posts
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { username } = await params;

  const target = await prisma.user.findFirst({
    where: { username: username.toLowerCase(), isDeactivated: false },
    select: { id: true, isPrivate: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (!(await canViewUserPosts(viewerId, target.id, target.isPrivate))) {
    return NextResponse.json(
      { error: "This account is private" },
      { status: 403 },
    );
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const mediaOnly = new URL(req.url).searchParams.get("mediaOnly") === "1";

  const posts = await prisma.post.findMany({
    where: {
      authorId: target.id,
      ...(mediaOnly ? { media: { some: {} } } : {}),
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
