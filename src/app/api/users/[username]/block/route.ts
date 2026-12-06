import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { findUserByIdOrUsername, lockUserPair } from "@/src/lib/social";

type Params = { params: Promise<{ username: string }> };

// POST /api/users/[username]/block — the segment accepts a user ID or username.
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { username } = await params;
  const target = await findUserByIdOrUsername(username);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const id = target.id;
  if (id === viewerId) {
    return NextResponse.json(
      { error: "You can't block yourself" },
      { status: 400 },
    );
  }

  await prisma.$transaction(async (tx) => {
    await lockUserPair(tx, viewerId, id);
    await tx.block.upsert({
      where: { blockerId_blockedId: { blockerId: viewerId, blockedId: id } },
      create: { blockerId: viewerId, blockedId: id },
      update: {},
    });
    await tx.follow.deleteMany({
      where: {
        OR: [
          { followerId: viewerId, followingId: id },
          { followerId: id, followingId: viewerId },
        ],
      },
    });
    await tx.followRequest.deleteMany({
      where: {
        OR: [
          { senderId: viewerId, receiverId: id },
          { senderId: id, receiverId: viewerId },
        ],
      },
    });
    await tx.mute.deleteMany({
      where: {
        OR: [
          { muterId: viewerId, mutedId: id },
          { muterId: id, mutedId: viewerId },
        ],
      },
    });
    await tx.notification.deleteMany({
      where: {
        OR: [
          { actorId: viewerId, recipientId: id },
          { actorId: id, recipientId: viewerId },
        ],
      },
    });
  });

  return NextResponse.json({ blocked: true });
}

// DELETE /api/users/[username]/block — unblock without restoring follows.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { username } = await params;
  const target = await findUserByIdOrUsername(username);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const id = target.id;
  if (id === viewerId) {
    return NextResponse.json(
      { error: "You can't unblock yourself" },
      { status: 400 },
    );
  }
  await prisma.$transaction(async (tx) => {
    await lockUserPair(tx, viewerId, id);
    await tx.block.deleteMany({
      where: { blockerId: viewerId, blockedId: id },
    });
  });
  return NextResponse.json({ blocked: false });
}
