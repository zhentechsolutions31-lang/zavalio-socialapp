import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { findViewablePost } from "@/src/lib/post-access";

type Params = { params: Promise<{ id: string }> };

// POST /api/posts/[id]/save — save a post (idempotent via upsert)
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

  await prisma.savedPost.upsert({
    where: { postId_userId: { postId: id, userId: viewerId } },
    create: { postId: id, userId: viewerId },
    update: {},
  });

  return NextResponse.json({ savedByMe: true });
}

// DELETE /api/posts/[id]/save — unsave a post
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

  await prisma.savedPost.deleteMany({
    where: { postId: id, userId: viewerId },
  });

  return NextResponse.json({ savedByMe: false });
}
