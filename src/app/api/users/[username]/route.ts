import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { getRelationshipMap } from "@/src/lib/social";
import { isBlockedBetween } from "@/src/lib/visibility";

// GET /api/users/[username] — public profile
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { username } = await params;

  const user = await prisma.user.findFirst({
    where: {
      username: username.toLowerCase(),
      isDeactivated: false,
    },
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
        select: {
          posts: true,
          followers: true,
          following: true,
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (
    viewerId &&
    viewerId !== user.id &&
    (await isBlockedBetween(viewerId, user.id))
  ) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const relationships = await getRelationshipMap(
    viewerId,
    viewerId && viewerId !== user.id ? [user.id] : [],
  );
  const relationship = relationships.get(user.id);
  const { _count, lastSeenAt, showLastSeen, ...rest } = user;

  return NextResponse.json({
    user: {
      ...rest,
      postsCount: _count.posts,
      followersCount: _count.followers,
      followingCount: _count.following,
      ...relationship,
      isOwnProfile: viewerId === user.id,
      // Only expose lastSeenAt to the viewer if the user allows it
      lastSeenAt: showLastSeen || viewerId === user.id ? lastSeenAt : null,
    },
  });
}
