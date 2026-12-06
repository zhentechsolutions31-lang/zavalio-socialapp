import "server-only";
import type { Prisma } from "@prisma/client";
import type { UserDTO } from "@/src/types";
import { prisma } from "@/src/lib/prisma";

export const socialUserSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  bio: true,
  isPrivate: true,
  createdAt: true,
  _count: {
    select: { posts: true, followers: true, following: true },
  },
} satisfies Prisma.UserSelect;

export type SocialUser = Prisma.UserGetPayload<{
  select: typeof socialUserSelect;
}>;

export interface RelationshipState {
  isFollowedByMe: boolean;
  isFollowingMe: boolean;
  hasPendingRequest: boolean;
  isMutedByMe: boolean;
  isBlocked: boolean;
  isBlockedByMe: boolean;
}

export type RelationshipMap = Map<string, RelationshipState>;

export class SocialGraphError extends Error {
  constructor(
    message: string,
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = "SocialGraphError";
  }
}

/**
 * Serialize relationship mutations for a pair. Every follow/block/mute/request
 * mutation takes these row locks in the same order, so a concurrent operation
 * cannot leave a Follow beside a Block or consume an already-cancelled request.
 */
export async function lockUserPair(
  tx: Prisma.TransactionClient,
  firstUserId: string,
  secondUserId: string,
): Promise<void> {
  const [first, second] =
    firstUserId < secondUserId
      ? [firstUserId, secondUserId]
      : [secondUserId, firstUserId];
  await tx.$queryRaw`
    SELECT id FROM \`User\`
    WHERE id IN (${first}, ${second})
    ORDER BY id
    FOR UPDATE
  `;
}

/**
 * Resolve the shared /api/users/[username] segment. IDs take precedence over
 * usernames because a valid username can otherwise impersonate another user's
 * exposed ID. A deactivated ID match does not fall through to a username match.
 */
export async function findUserByIdOrUsername(identifier: string) {
  const byId = await prisma.user.findUnique({
    where: { id: identifier },
    select: { id: true, isPrivate: true, isDeactivated: true },
  });
  if (byId) return byId;
  return prisma.user.findFirst({
    where: { username: identifier.toLowerCase() },
    select: { id: true, isPrivate: true, isDeactivated: true },
  });
}

/** Resolve an active user from either an ID or username. */
export async function findActiveUser(identifier: string) {
  const user = await findUserByIdOrUsername(identifier);
  if (!user || user.isDeactivated) return null;
  return { id: user.id, isPrivate: user.isPrivate };
}

function emptyRelationship(): RelationshipState {
  return {
    isFollowedByMe: false,
    isFollowingMe: false,
    hasPendingRequest: false,
    isMutedByMe: false,
    isBlocked: false,
    isBlockedByMe: false,
  };
}

/** Load every relationship needed by people-list buttons in three batched reads. */
export async function getRelationshipMap(
  viewerId: string | null,
  userIds: string[],
): Promise<RelationshipMap> {
  const ids = [...new Set(userIds)];
  const relationships: RelationshipMap = new Map(
    ids.map((id) => [id, emptyRelationship()]),
  );
  if (!viewerId || ids.length === 0) return relationships;

  const [outgoing, incoming, requests, blocks, mutes] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: viewerId, followingId: { in: ids } },
      select: { followingId: true },
    }),
    prisma.follow.findMany({
      where: { followingId: viewerId, followerId: { in: ids } },
      select: { followerId: true },
    }),
    prisma.followRequest.findMany({
      where: { senderId: viewerId, receiverId: { in: ids } },
      select: { receiverId: true },
    }),
    prisma.block.findMany({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: { in: ids } },
          { blockerId: { in: ids }, blockedId: viewerId },
        ],
      },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.mute.findMany({
      where: { muterId: viewerId, mutedId: { in: ids } },
      select: { mutedId: true },
    }),
  ]);

  for (const follow of outgoing) {
    relationships.get(follow.followingId)!.isFollowedByMe = true;
  }
  for (const follow of incoming) {
    relationships.get(follow.followerId)!.isFollowingMe = true;
  }
  for (const request of requests) {
    relationships.get(request.receiverId)!.hasPendingRequest = true;
  }
  for (const mute of mutes) {
    relationships.get(mute.mutedId)!.isMutedByMe = true;
  }
  for (const block of blocks) {
    const otherId =
      block.blockerId === viewerId ? block.blockedId : block.blockerId;
    const state = relationships.get(otherId);
    if (state) {
      state.isBlocked = true;
      state.isBlockedByMe = block.blockerId === viewerId;
    }
  }

  return relationships;
}

export function serializeSocialUser(
  user: SocialUser,
  relationship?: RelationshipState,
): UserDTO {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    isPrivate: user.isPrivate,
    postsCount: user._count.posts,
    followersCount: user._count.followers,
    followingCount: user._count.following,
    createdAt: user.createdAt.toISOString(),
    ...relationship,
  };
}
