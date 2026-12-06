import { Prisma } from "@prisma/client";
import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { createNotification, emitNotification } from "@/src/lib/notify";
import { prisma } from "@/src/lib/prisma";
import {
  findActiveUser,
  lockUserPair,
  SocialGraphError,
} from "@/src/lib/social";
import { isBlockedBetween } from "@/src/lib/visibility";

type Params = { params: Promise<{ username: string }> };

// POST /api/users/[username]/follow — the segment accepts a user ID or username.
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { username } = await params;
  const target = await findActiveUser(username);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const id = target.id;
  if (id === viewerId) {
    return NextResponse.json(
      { error: "You can't follow yourself" },
      { status: 400 },
    );
  }
  if (await isBlockedBetween(viewerId, id)) {
    return NextResponse.json(
      { error: "You can't follow this user" },
      { status: 403 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockUserPair(tx, viewerId, id);
      const currentTarget = await tx.user.findFirst({
        where: { id, isDeactivated: false },
        select: { isPrivate: true },
      });
      if (!currentTarget) {
        throw new SocialGraphError("User not found", 404);
      }

      const block = await tx.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: id },
            { blockerId: id, blockedId: viewerId },
          ],
        },
        select: { blockerId: true },
      });
      if (block) {
        throw new SocialGraphError("You can't follow this user", 403);
      }

      const [follow, request] = await Promise.all([
        tx.follow.findUnique({
          where: {
            followerId_followingId: { followerId: viewerId, followingId: id },
          },
          select: { followerId: true },
        }),
        tx.followRequest.findUnique({
          where: {
            senderId_receiverId: { senderId: viewerId, receiverId: id },
          },
          select: { id: true },
        }),
      ]);
      if (follow || request) {
        throw new SocialGraphError(
          follow ? "You already follow this user" : "Request already sent",
          409,
        );
      }

      if (currentTarget.isPrivate) {
        await tx.followRequest.create({
          data: { senderId: viewerId, receiverId: id },
        });
        const notification = await createNotification(tx, {
          recipientId: id,
          actorId: viewerId,
          type: "FOLLOW_REQUEST",
        });
        return {
          state: "requested" as const,
          notificationId: notification?.id ?? null,
        };
      }

      await tx.follow.create({
        data: { followerId: viewerId, followingId: id },
      });
      // A public account may previously have been private; clear stale requests.
      await tx.followRequest.deleteMany({
        where: { senderId: viewerId, receiverId: id },
      });
      await tx.notification.deleteMany({
        where: {
          recipientId: id,
          actorId: viewerId,
          type: "FOLLOW_REQUEST",
        },
      });
      const notification = await createNotification(tx, {
        recipientId: id,
        actorId: viewerId,
        type: "FOLLOW",
      });
      return {
        state: "following" as const,
        notificationId: notification?.id ?? null,
      };
    });

    const { state, notificationId } = result;
    if (notificationId) {
      emitNotification(id, notificationId);
    }
    return NextResponse.json({ state }, { status: 201 });
  } catch (error) {
    if (error instanceof SocialGraphError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Follow or request already exists" },
        { status: 409 },
      );
    }
    throw error;
  }
}

// DELETE /api/users/[username]/follow — unfollow or cancel a pending request.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { username } = await params;
  const target = await findActiveUser(username);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const id = target.id;
  if (id === viewerId) {
    return NextResponse.json(
      { error: "You can't unfollow yourself" },
      { status: 400 },
    );
  }
  if (await isBlockedBetween(viewerId, id)) {
    return NextResponse.json(
      { error: "You can't change this follow" },
      { status: 403 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await lockUserPair(tx, viewerId, id);
      const block = await tx.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: id },
            { blockerId: id, blockedId: viewerId },
          ],
        },
        select: { blockerId: true },
      });
      if (block) {
        throw new SocialGraphError("You can't change this follow", 403);
      }

      await tx.follow.deleteMany({
        where: { followerId: viewerId, followingId: id },
      });
      await tx.followRequest.deleteMany({
        where: { senderId: viewerId, receiverId: id },
      });
      await tx.notification.deleteMany({
        where: {
          recipientId: id,
          actorId: viewerId,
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

  return NextResponse.json({ state: "unfollowed" });
}
