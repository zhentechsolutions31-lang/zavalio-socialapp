import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { updateProfileSchema } from "@/src/lib/validations";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";

// GET /api/users/me — return the logged-in user's full profile
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      bio: true,
      website: true,
      location: true,
      avatarUrl: true,
      coverUrl: true,
      dateOfBirth: true,
      gender: true,
      isPrivate: true,
      showLastSeen: true,
      whoCanMessage: true,
      muteAllNotifications: true,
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
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { _count, ...rest } = user;
  return NextResponse.json({
    user: {
      ...rest,
      postsCount: _count.posts,
      followersCount: _count.followers,
      followingCount: _count.following,
    },
  });
}

// PATCH /api/users/me — update profile fields
export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Media URLs must be hosted on our Cloudinary account.
  for (const url of [data.avatarUrl, data.coverUrl]) {
    if (url && !isCloudinaryUrl(url)) {
      return NextResponse.json({ error: "Invalid image URL" }, { status: 400 });
    }
  }

  // If username is being changed, check uniqueness
  if (data.username) {
    const existing = await prisma.user.findFirst({
      where: {
        username: data.username.toLowerCase(),
        NOT: { id: session.user.id },
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Username is already taken", field: "username" },
        { status: 409 },
      );
    }
    data.username = data.username.toLowerCase();
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.username !== undefined && { username: data.username }),
      ...(data.bio !== undefined && { bio: data.bio }),
      ...(data.website !== undefined && { website: data.website }),
      ...(data.location !== undefined && { location: data.location }),
      ...(data.avatarUrl !== undefined && { avatarUrl: data.avatarUrl }),
      ...(data.coverUrl !== undefined && { coverUrl: data.coverUrl }),
      ...(data.isPrivate !== undefined && { isPrivate: data.isPrivate }),
      ...(data.showLastSeen !== undefined && {
        showLastSeen: data.showLastSeen,
      }),
      ...(data.whoCanMessage !== undefined && {
        whoCanMessage: data.whoCanMessage,
      }),
      ...(data.muteAllNotifications !== undefined && {
        muteAllNotifications: data.muteAllNotifications,
      }),
      ...(data.gender !== undefined && { gender: data.gender ?? undefined }),
      ...(data.dateOfBirth !== undefined && {
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
      }),
    },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      bio: true,
      website: true,
      location: true,
      avatarUrl: true,
      coverUrl: true,
      isPrivate: true,
      showLastSeen: true,
      whoCanMessage: true,
      muteAllNotifications: true,
    },
  });

  return NextResponse.json({ user });
}
