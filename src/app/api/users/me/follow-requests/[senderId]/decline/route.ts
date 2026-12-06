import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { lockUserPair, SocialGraphError } from "@/src/lib/social";

type Params = { params: Promise<{ senderId: string }> };

// POST /api/users/me/follow-requests/[senderId]/decline
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { senderId } = await params;
  if (senderId === viewerId) {
    return NextResponse.json(
      { error: "Follow request not found" },
      { status: 404 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await lockUserPair(tx, viewerId, senderId);
      const block = await tx.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: senderId },
            { blockerId: senderId, blockedId: viewerId },
          ],
        },
        select: { blockerId: true },
      });
      if (block) {
        throw new SocialGraphError("You can't decline this request", 403);
      }

      const deleted = await tx.followRequest.deleteMany({
        where: { senderId, receiverId: viewerId },
      });
      if (deleted.count === 0) {
        throw new SocialGraphError("Follow request not found", 404);
      }
      await tx.notification.deleteMany({
        where: {
          recipientId: viewerId,
          actorId: senderId,
          type: "FOLLOW_REQUEST",
        },
      });
    });
  } catch (error) {
    if (error instanceof SocialGraphError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    throw error;
  }
  return NextResponse.json({ state: "declined" });
}
