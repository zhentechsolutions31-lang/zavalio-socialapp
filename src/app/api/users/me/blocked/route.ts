import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { serializeSocialUser, socialUserSelect } from "@/src/lib/social";
import { parsePaginationParams } from "@/src/lib/utils";

// GET /api/users/me/blocked — users blocked by the viewer.
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const blocks = await prisma.block.findMany({
    where: { blockerId: viewerId, blocked: { isDeactivated: false } },
    take: limit + 1,
    ...(cursor
      ? {
          skip: 1,
          cursor: {
            blockerId_blockedId: { blockerId: viewerId, blockedId: cursor },
          },
        }
      : {}),
    orderBy: [{ createdAt: "desc" }, { blockedId: "desc" }],
    select: {
      blockedId: true,
      blocked: { select: socialUserSelect },
    },
  });

  const hasMore = blocks.length > limit;
  const items = hasMore ? blocks.slice(0, limit) : blocks;
  return NextResponse.json({
    blocked: items.map((block) => serializeSocialUser(block.blocked)),
    nextCursor: hasMore ? items[items.length - 1].blockedId : null,
  });
}
