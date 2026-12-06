import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { createNotification, emitNotification } from "@/src/lib/notify";
import { prisma } from "@/src/lib/prisma";
import { lockUserPair, SocialGraphError } from "@/src/lib/social";

type Params = { params: Promise<{ senderId: string }> };

// POST /api/users/me/follow-requests/[senderId]/accept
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

  let notificationId: string | null = null;
  try {
    notificationId = await prisma.$transaction(async (tx) => {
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
        throw new SocialGraphError("You can't accept this request", 403);
      }

      const request = await tx.followRequest.findUnique({
        where: { senderId_receiverId: { senderId, receiverId: viewerId } },
        select: {
          id: true,
          sender: { select: { isDeactivated: true } },
        },
      });
      if (!request || request.sender.isDeactivated) {
        throw new SocialGraphError("Follow request not found", 404);
      }

      // Consume the request before creating the Follow. The pair lock makes
      // this atomic with the sender's cancel and either user's block.
      const consumed = await tx.followRequest.deleteMany({
        where: { id: request.id, senderId, receiverId: viewerId },
      });
      if (consumed.count === 0) {
        throw new SocialGraphError("Follow request not found", 404);
      }

      await tx.follow.upsert({
        where: {
          followerId_followingId: {
            followerId: senderId,
            followingId: viewerId,
          },
        },
        create: { followerId: senderId, followingId: viewerId },
        update: {},
      });
      await tx.notification.deleteMany({
        where: {
          recipientId: viewerId,
          actorId: senderId,
          type: "FOLLOW_REQUEST",
        },
      });
      const notification = await createNotification(tx, {
        recipientId: senderId,
        actorId: viewerId,
        type: "FOLLOW",
      });
      return notification?.id ?? null;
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

  if (notificationId) {
    emitNotification(senderId, notificationId);
  }
  return NextResponse.json({ state: "following" });
}
