import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  getRelationshipMap,
  serializeSocialUser,
  socialUserSelect,
} from "@/src/lib/social";
import { parsePaginationParams } from "@/src/lib/utils";

interface RankedUser {
  id: string;
}

interface RankedHashtag {
  tag: string;
  postsCount: number | bigint;
}

// GET /api/users/search?q= — people plus visible hashtag results.
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const searchParams = new URL(req.url).searchParams;
  const query = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const { limit } = parsePaginationParams(searchParams);
  if (!query) {
    return NextResponse.json({ users: [], hashtags: [] });
  }

  const viewerKey = viewerId ?? "";
  const normalized = query.replace(/^#+/, "").toLowerCase();
  const usernameQuery = query.toLowerCase();
  const nameQuery = query.toLowerCase();

  // Rank in SQL before LIMIT so an exact username or a popular prefix match
  // cannot be displaced by an arbitrary page of contains matches.
  const [ranked, hashtagRows] = await Promise.all([
    prisma.$queryRaw<RankedUser[]>`
      SELECT u.id
      FROM \`User\` u
      WHERE u.isDeactivated = FALSE
        AND u.id <> ${viewerKey}
        AND (
          LOCATE(${usernameQuery}, LOWER(u.username)) > 0
          OR LOCATE(${nameQuery}, LOWER(u.name)) > 0
        )
        AND NOT EXISTS (
          SELECT 1 FROM \`Block\` b
          WHERE (b.blockerId = u.id AND b.blockedId = ${viewerKey})
            OR (b.blockerId = ${viewerKey} AND b.blockedId = u.id)
        )
      ORDER BY
        CASE
          WHEN LOWER(u.username) = ${usernameQuery} THEN 0
          WHEN LOCATE(${usernameQuery}, LOWER(u.username)) = 1 THEN 1
          WHEN LOCATE(${nameQuery}, LOWER(u.name)) = 1 THEN 2
          ELSE 3
        END ASC,
        (SELECT COUNT(*) FROM \`Follow\` f WHERE f.followingId = u.id) DESC,
        u.username ASC
      LIMIT ${limit}
    `,
    normalized
      ? prisma.$queryRaw<RankedHashtag[]>`
          SELECT h.tag, COUNT(p.id) AS postsCount
          FROM \`Hashtag\` h
          JOIN \`PostHashtag\` ph ON ph.hashtagId = h.id
          JOIN \`Post\` p ON p.id = ph.postId
          JOIN \`User\` u ON u.id = p.authorId
          WHERE LOCATE(${normalized}, LOWER(h.tag)) > 0
            AND u.isDeactivated = FALSE
            AND NOT EXISTS (
              SELECT 1 FROM \`Block\` b
              WHERE (b.blockerId = u.id AND b.blockedId = ${viewerKey})
                OR (b.blockerId = ${viewerKey} AND b.blockedId = u.id)
            )
            AND NOT EXISTS (
              SELECT 1 FROM \`Mute\` m
              WHERE m.muterId = ${viewerKey} AND m.mutedId = u.id
            )
            AND (
              u.isPrivate = FALSE
              OR u.id = ${viewerKey}
              OR EXISTS (
                SELECT 1 FROM \`Follow\` f
                WHERE f.followerId = ${viewerKey} AND f.followingId = u.id
              )
            )
          GROUP BY h.id, h.tag
          HAVING COUNT(p.id) > 0
          ORDER BY (h.tag = ${normalized}) DESC, postsCount DESC, h.tag ASC
          LIMIT ${limit}
        `
      : Promise.resolve<RankedHashtag[]>([]),
  ]);

  const ids = ranked.map((row) => row.id);
  const users = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: socialUserSelect,
      })
    : [];
  const byId = new Map(users.map((user) => [user.id, user]));
  const relationships = await getRelationshipMap(viewerId, ids);
  const rankedUsers = ranked.flatMap((row) => {
    const user = byId.get(row.id);
    return user ? [serializeSocialUser(user, relationships.get(user.id))] : [];
  });

  return NextResponse.json({
    users: rankedUsers,
    hashtags: hashtagRows.map((row) => ({
      tag: row.tag,
      postsCount: Number(row.postsCount),
    })),
  });
}
