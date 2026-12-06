import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { notify } from "@/src/lib/notify";
import { findViewablePost } from "@/src/lib/post-access";

type Params = { params: Promise<{ id: string }> };

// POST /api/posts/[id]/like — like a post (idempotent via upsert)
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const post = await findViewablePost(id, viewerId);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  await prisma.postLike.upsert({
    where: { postId_userId: { postId: id, userId: viewerId } },
    create: { postId: id, userId: viewerId },
    update: {},
  });

  await notify({
    recipientId: post.authorId,
    actorId: viewerId,
    type: "POST_LIKE",
    postId: id,
  });

  const likesCount = await prisma.postLike.count({ where: { postId: id } });
  return NextResponse.json({ likesCount, likedByMe: true });
}

// DELETE /api/posts/[id]/like — unlike a post
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const post = await findViewablePost(id, viewerId);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  await prisma.postLike.deleteMany({
    where: { postId: id, userId: viewerId },
  });

  const likesCount = await prisma.postLike.count({ where: { postId: id } });
  return NextResponse.json({ likesCount, likedByMe: false });
}
