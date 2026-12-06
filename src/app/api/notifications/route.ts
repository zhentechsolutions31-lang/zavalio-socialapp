import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  loadFollowingActorIds,
  loadPostPreviews,
  notificationInclude,
  notificationVisibilityWhere,
  serializeNotification,
} from "@/src/lib/notifications";
import { parsePaginationParams } from "@/src/lib/utils";

// GET /api/notifications — my notifications, newest first (cursor)
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );

  const rows = await prisma.notification.findMany({
    where: notificationVisibilityWhere(viewerId),
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: notificationInclude,
  });

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const postIds = items
    .map((item) => item.postId)
    .filter((id): id is string => Boolean(id));
  const followActorIds = items
    .filter((item) => item.type === "FOLLOW")
    .map((item) => item.actorId);

  const [postPreviews, followingActorIds] = await Promise.all([
    loadPostPreviews(postIds),
    loadFollowingActorIds(viewerId, followActorIds),
  ]);

  return NextResponse.json({
    items: items.map((item) =>
      serializeNotification(item, {
        postPreview: item.postId ? postPreviews.get(item.postId) : null,
        ...(item.type === "FOLLOW"
          ? { isFollowingActor: followingActorIds.has(item.actorId) }
          : {}),
      }),
    ),
    nextCursor,
  });
}
