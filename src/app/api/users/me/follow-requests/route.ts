import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { serializeSocialUser, socialUserSelect } from "@/src/lib/social";
import { getBlockedUserIds } from "@/src/lib/visibility";
import { parsePaginationParams } from "@/src/lib/utils";

// GET /api/users/me/follow-requests — pending requests sent to the viewer.
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );
  const hidden = await getBlockedUserIds(viewerId);

  const requests = await prisma.followRequest.findMany({
    where: {
      receiverId: viewerId,
      sender: { isDeactivated: false },
      ...(hidden.length > 0 ? { senderId: { notIn: hidden } } : {}),
    },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      createdAt: true,
      sender: { select: socialUserSelect },
    },
  });

  const hasMore = requests.length > limit;
  const items = hasMore ? requests.slice(0, limit) : requests;
  return NextResponse.json({
    requests: items.map((request) => ({
      ...serializeSocialUser(request.sender),
      requestId: request.id,
      requestedAt: request.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? items[items.length - 1].id : null,
  });
}
