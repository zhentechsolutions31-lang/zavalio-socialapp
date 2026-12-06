import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { findViewableComment } from "@/src/lib/post-access";

type Params = { params: Promise<{ id: string }> };

// POST /api/comments/[id]/pin — pin a comment (post owner only)
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  const comment = await findViewableComment(id, viewerId);
  if (!comment) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }
  if (comment.post.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.$transaction([
    prisma.comment.updateMany({
      where: { postId: comment.postId, isPinned: true },
      data: { isPinned: false },
    }),
    prisma.comment.update({ where: { id }, data: { isPinned: true } }),
  ]);

  return NextResponse.json({ ok: true });
}

// DELETE /api/comments/[id]/pin — unpin a comment (post owner only)
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  const comment = await findViewableComment(id, viewerId);
  if (!comment) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }
  if (comment.post.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.comment.update({ where: { id }, data: { isPinned: false } });

  return NextResponse.json({ ok: true });
}
