import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  findActiveUser,
  getRelationshipMap,
  serializeSocialUser,
  socialUserSelect,
} from "@/src/lib/social";
import { getBlockedUserIds, isBlockedBetween } from "@/src/lib/visibility";
import { parsePaginationParams } from "@/src/lib/utils";

type Params = { params: Promise<{ username: string }> };

// GET /api/users/[username]/following — ID or username, searchable privacy-filtered list.
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { username: identifier } = await params;
  const searchParams = new URL(req.url).searchParams;
  const { cursor, limit } = parsePaginationParams(searchParams);
  const query = (searchParams.get("q") ?? "").trim().slice(0, 100);

  const target = await findActiveUser(identifier);
  if (!target || (viewerId && (await isBlockedBetween(viewerId, target.id)))) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const hidden = viewerId ? await getBlockedUserIds(viewerId) : [];
  const following = await prisma.follow.findMany({
    where: {
      followerId: target.id,
      following: {
        isDeactivated: false,
        ...(hidden.length > 0 ? { id: { notIn: hidden } } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query } },
                { username: { contains: query.toLowerCase() } },
              ],
            }
          : {}),
      },
    },
    take: limit + 1,
    ...(cursor
      ? {
          skip: 1,
          cursor: {
            followerId_followingId: {
              followerId: target.id,
              followingId: cursor,
            },
          },
        }
      : {}),
    orderBy: [{ createdAt: "desc" }, { followingId: "desc" }],
    select: {
      followingId: true,
      following: { select: socialUserSelect },
    },
  });

  const hasMore = following.length > limit;
  const items = hasMore ? following.slice(0, limit) : following;
  const relationships = await getRelationshipMap(
    viewerId,
    items.map((item) => item.following.id),
  );

  return NextResponse.json({
    following: items.map((item) =>
      serializeSocialUser(item.following, relationships.get(item.following.id)),
    ),
    nextCursor: hasMore ? items[items.length - 1].followingId : null,
  });
}
