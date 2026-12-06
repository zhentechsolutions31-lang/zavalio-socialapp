import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { parsePaginationParams } from "@/src/lib/utils";
import { callInclude, serializeCall } from "@/src/lib/calls";
import type { CallDTO } from "@/src/types";

// GET /api/calls — my call history as caller or callee (cursor, newest first).
export async function GET(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { cursor, limit } = parsePaginationParams(new URL(req.url).searchParams);

  const calls = await prisma.call.findMany({
    where: {
      OR: [
        { callerId: viewerId, hiddenForCaller: false },
        { calleeId: viewerId, hiddenForCallee: false },
      ],
    },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: callInclude,
  });

  const hasMore = calls.length > limit;
  const kept = hasMore ? calls.slice(0, limit) : calls;
  const nextCursor = hasMore ? kept[kept.length - 1].id : null;

  const items: CallDTO[] = kept.map(serializeCall);

  return NextResponse.json({ items, nextCursor });
}
