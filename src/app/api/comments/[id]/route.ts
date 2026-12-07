import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildCommentInclude, serializeComment } from "@/src/lib/posts";
import { findViewableComment } from "@/src/lib/post-access";
import { extractMentions, notifyMentions } from "@/src/lib/caption";

type Params = { params: Promise<{ id: string }> };

const updateCommentSchema = z.object({
  body: z.string().min(1).max(2200),
});

// PATCH /api/comments/[id] — edit a comment body (author only)
export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  const existing = await findViewableComment(id, viewerId);
  if (!existing) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }
  if (existing.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = updateCommentSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const comment = await prisma.comment.update({
    where: { id },
    data: { body: parsed.data.body },
    include: buildCommentInclude(viewerId),
  });

  // Notify only mentions added by this edit, not ones already present.
  await notifyMentions({
    text: parsed.data.body,
    actorId: viewerId,
    postId: existing.postId,
    commentId: id,
    excludeUsernames: extractMentions(existing.body),
  });

  return NextResponse.json({ comment: serializeComment(comment, viewerId) });
}

// DELETE /api/comments/[id] — delete a comment (author or post owner)
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  const existing = await findViewableComment(id, viewerId);
  if (!existing) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }
  if (existing.authorId !== viewerId && existing.post.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.comment.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
