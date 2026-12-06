import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  findActiveUser,
  lockUserPair,
  SocialGraphError,
} from "@/src/lib/social";
import { isBlockedBetween } from "@/src/lib/visibility";

type Params = { params: Promise<{ username: string }> };

// POST /api/users/[username]/mute — the segment accepts a user ID or username.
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
      { error: "You can't mute yourself" },
      { status: 400 },
    );
  }
  if (await isBlockedBetween(viewerId, id)) {
    return NextResponse.json(
      { error: "You can't mute this user" },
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
        throw new SocialGraphError("You can't mute this user", 403);
      }
      await tx.mute.upsert({
        where: { muterId_mutedId: { muterId: viewerId, mutedId: id } },
        create: { muterId: viewerId, mutedId: id },
        update: {},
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
  return NextResponse.json({ muted: true });
}

// DELETE /api/users/[username]/mute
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
      { error: "You can't unmute yourself" },
      { status: 400 },
    );
  }
  await prisma.$transaction(async (tx) => {
    await lockUserPair(tx, viewerId, id);
    await tx.mute.deleteMany({
      where: { muterId: viewerId, mutedId: id },
    });
  });
  return NextResponse.json({ muted: false });
}
