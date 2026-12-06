import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { notify } from "@/src/lib/notify";
import { findViewableComment } from "@/src/lib/post-access";

type Params = { params: Promise<{ id: string }> };

// POST /api/comments/[id]/like — like a comment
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

  await prisma.commentLike.upsert({
    where: { commentId_userId: { commentId: id, userId: viewerId } },
    create: { commentId: id, userId: viewerId },
    update: {},
  });

  await notify({
    recipientId: comment.authorId,
    actorId: viewerId,
    type: "COMMENT_LIKE",
    commentId: id,
  });

  const likesCount = await prisma.commentLike.count({
    where: { commentId: id },
  });
  return NextResponse.json({ likesCount, likedByMe: true });
}

// DELETE /api/comments/[id]/like — unlike a comment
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

  await prisma.commentLike.deleteMany({
    where: { commentId: id, userId: viewerId },
  });

  const likesCount = await prisma.commentLike.count({
    where: { commentId: id },
  });
  return NextResponse.json({ likesCount, likedByMe: false });
}
