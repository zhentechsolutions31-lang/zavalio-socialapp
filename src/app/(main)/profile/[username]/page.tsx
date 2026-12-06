import { notFound } from "next/navigation";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { ProfileHeader } from "@/src/components/profile/ProfileHeader";
import { ProfileTabs } from "@/src/components/profile/ProfileTabs";
import type { Metadata } from "next";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  const session = await auth();
  const viewerId = session?.user?.id ?? null;

  const user = await prisma.user.findFirst({
    where: { username: username.toLowerCase(), isDeactivated: false },
    select: {
      id: true,
      name: true,
      username: true,
      bio: true,
      website: true,
      location: true,
      avatarUrl: true,
      coverUrl: true,
      isPrivate: true,
      showLastSeen: true,
      lastSeenAt: true,
      createdAt: true,
      _count: {
        select: { posts: true, followers: true, following: true },
      },
    },
  });

  if (!user) notFound();

  // A block in either direction makes the profile unavailable.
  if (viewerId && viewerId !== user.id) {
    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: user.id },
          { blockerId: user.id, blockedId: viewerId },
        ],
      },
    });
    if (block) notFound();
  }

  let isFollowedByMe = false;
  let isFollowingMe = false;
  let hasPendingRequest = false;
  let isMutedByMe = false;

  if (viewerId && viewerId !== user.id) {
    const [follow, followBack, request, mute] = await Promise.all([
      prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: user.id,
          },
        },
      }),
      prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: user.id,
            followingId: viewerId,
          },
        },
      }),
      prisma.followRequest.findUnique({
        where: {
          senderId_receiverId: { senderId: viewerId, receiverId: user.id },
        },
      }),
      prisma.mute.findUnique({
        where: { muterId_mutedId: { muterId: viewerId, mutedId: user.id } },
      }),
    ]);
    isFollowedByMe = !!follow;
    isFollowingMe = !!followBack;
    hasPendingRequest = !!request;
    isMutedByMe = !!mute;
  }

  const { _count, ...rest } = user;
  const profileData = {
    ...rest,
    postsCount: _count.posts,
    followersCount: _count.followers,
    followingCount: _count.following,
    isFollowedByMe,
    isFollowingMe,
    hasPendingRequest,
    isMutedByMe,
    isOwnProfile: viewerId === user.id,
    lastSeenAt:
      user.showLastSeen || viewerId === user.id ? user.lastSeenAt : null,
  };

  const isPrivateAndNotFollowing =
    user.isPrivate && !isFollowedByMe && viewerId !== user.id;

  return (
    <div className="mx-auto max-w-[630px] pb-10">
      <ProfileHeader profile={profileData} />
      {isPrivateAndNotFollowing ? (
        <div className="px-4 py-16 text-center">
          <div className="mb-4 text-5xl">🔒</div>
          <p className="mb-1 text-lg font-semibold">This account is private</p>
          <p className="text-muted-foreground text-sm">
            Follow {user.name} to see their posts.
          </p>
        </div>
      ) : (
        <ProfileTabs
          username={user.username}
          isOwnProfile={viewerId === user.id}
        />
      )}
    </div>
  );
}
