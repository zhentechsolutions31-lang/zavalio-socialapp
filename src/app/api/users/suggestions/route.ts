import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  getRelationshipMap,
  serializeSocialUser,
  socialUserSelect,
} from "@/src/lib/social";
import { parsePaginationParams } from "@/src/lib/utils";

interface SuggestionRank {
  id: string;
  mutualCount: number | bigint;
  followersCount: number | bigint;
}

// GET /api/users/suggestions — mutual followers first, then audience size.
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { limit } = parsePaginationParams(new URL(req.url).searchParams);
  const ranked = await prisma.$queryRaw<SuggestionRank[]>`
    SELECT
      u.id,
      COUNT(DISTINCT mutual.followerId) AS mutualCount,
      COUNT(DISTINCT followers.followerId) AS followersCount
    FROM \`User\` u
    LEFT JOIN \`Follow\` followers ON followers.followingId = u.id
    LEFT JOIN \`Follow\` mutual
      ON mutual.followingId = u.id
      AND mutual.followerId IN (
        SELECT followingId FROM \`Follow\` WHERE followerId = ${viewerId}
      )
    WHERE u.id <> ${viewerId}
      AND u.isDeactivated = FALSE
      AND NOT EXISTS (
        SELECT 1 FROM \`Follow\` mine
        WHERE mine.followerId = ${viewerId} AND mine.followingId = u.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM \`Block\` b
        WHERE (b.blockerId = ${viewerId} AND b.blockedId = u.id)
          OR (b.blockerId = u.id AND b.blockedId = ${viewerId})
      )
      AND NOT EXISTS (
        SELECT 1 FROM \`Mute\` m
        WHERE m.muterId = ${viewerId} AND m.mutedId = u.id
      )
    GROUP BY u.id
    ORDER BY mutualCount DESC, followersCount DESC, u.username ASC
    LIMIT ${limit}
  `;

  const ids = ranked.map((row) => row.id);
  const users = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: socialUserSelect,
      })
    : [];
  const byId = new Map(users.map((user) => [user.id, user]));
  const relationships = await getRelationshipMap(viewerId, ids);

  return NextResponse.json({
    suggestions: ranked.flatMap((row) => {
      const user = byId.get(row.id);
      if (!user) return [];
      return [
        {
          ...serializeSocialUser(user, relationships.get(user.id)),
          mutualCount: Number(row.mutualCount),
        },
      ];
    }),
  });
}
