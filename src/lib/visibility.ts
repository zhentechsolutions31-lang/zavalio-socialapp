import "server-only";
import { prisma } from "@/src/lib/prisma";

/**
 * User ids hidden from the viewer's people lists: blocks in either direction.
 * Muting is intentionally excluded because muted people remain in social lists.
 */
export async function getBlockedUserIds(viewerId: string): Promise<string[]> {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { blockerId: true, blockedId: true },
  });
  return [
    ...new Set(
      blocks.map((block) =>
        block.blockerId === viewerId ? block.blockedId : block.blockerId,
      ),
    ),
  ];
}

/**
 * User ids the viewer should not see content from: everyone they blocked, who
 * blocked them, and anyone they muted (docs/02 §D6–D7).
 */
export async function getHiddenUserIds(viewerId: string): Promise<string[]> {
  const [blocked, mutes] = await Promise.all([
    getBlockedUserIds(viewerId),
    prisma.mute.findMany({
      where: { muterId: viewerId },
      select: { mutedId: true },
    }),
  ]);
  return [...new Set([...blocked, ...mutes.map((mute) => mute.mutedId)])];
}

/** True if either user blocked the other. */
export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { blockerId: true },
  });
  return !!block;
}

/**
 * Whether the viewer can see a user's posts: their own always, public always
 * (unless blocked), private only if the viewer follows them.
 */
export async function canViewUserPosts(
  viewerId: string | null,
  targetId: string,
  isPrivate: boolean,
): Promise<boolean> {
  if (viewerId === targetId) return true;
  if (viewerId && (await isBlockedBetween(viewerId, targetId))) return false;
  if (!isPrivate) return true;
  if (!viewerId) return false;
  const follow = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId: viewerId,
        followingId: targetId,
      },
    },
    select: { followerId: true },
  });
  return !!follow;
}
