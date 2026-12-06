import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { syncPostHashtags, notifyMentions } from "@/src/lib/caption";
import {
  canViewPost,
  findViewablePost,
  postAccessSelect,
} from "@/src/lib/post-access";

type Params = { params: Promise<{ id: string }> };

const updatePostSchema = z.object({
  caption: z.string().max(2200).nullable().optional(),
  location: z.string().max(100).nullable().optional(),
});

// GET /api/posts/[id] — single post
export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { id } = await params;

  const accessiblePost = await findViewablePost(id, viewerId);
  if (!accessiblePost) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const post = await prisma.post.findUniqueOrThrow({
    where: { id },
    include: buildPostInclude(viewerId),
  });

  return NextResponse.json({ post: serializePost(post, viewerId) });
}

// PATCH /api/posts/[id] — edit caption/location (owner only)
export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.post.findUnique({
    where: { id },
    select: { ...postAccessSelect, caption: true },
  });
  if (!existing || !(await canViewPost(viewerId, existing))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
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

  const parsed = updatePostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const { caption, location } = parsed.data;
  const effectiveCaption = caption !== undefined ? caption : existing.caption;

  await prisma.post.update({
    where: { id },
    data: {
      ...(caption !== undefined && { caption }),
      ...(location !== undefined && { location }),
      editedAt: new Date(),
    },
  });

  await syncPostHashtags(id, effectiveCaption);
  await notifyMentions({
    text: effectiveCaption,
    actorId: viewerId,
    postId: id,
  });

  const updated = await prisma.post.findUniqueOrThrow({
    where: { id },
    include: buildPostInclude(viewerId),
  });

  return NextResponse.json({ post: serializePost(updated, viewerId) });
}

// DELETE /api/posts/[id] — delete a post (owner only)
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.post.findUnique({
    where: { id },
    select: postAccessSelect,
  });
  if (!existing || !(await canViewPost(viewerId, existing))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }
  if (existing.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.post.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
