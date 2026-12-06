import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { createCommentSchema } from "@/src/lib/validations";
import { buildCommentInclude, serializeComment } from "@/src/lib/posts";
import {
  buildVisibleCommentWhere,
  findViewableComment,
  findViewablePost,
} from "@/src/lib/post-access";
import { notify } from "@/src/lib/notify";
import { notifyMentions } from "@/src/lib/caption";
import { parsePaginationParams } from "@/src/lib/utils";
import { rateLimit } from "@/src/lib/rate-limit";
import { CONTENT_RATE_LIMIT } from "@/src/lib/constants";
import type { CommentDTO } from "@/src/types";

type Params = { params: Promise<{ id: string }> };

type CommentItem = CommentDTO & { replies: CommentDTO[] };

// GET /api/posts/[id]/comments — top-level comments with a preview of replies
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const { id } = await params;

  const post = await findViewablePost(id, viewerId);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const { cursor, limit } = parsePaginationParams(
    new URL(req.url).searchParams,
  );

  const commentVisibility = await buildVisibleCommentWhere(viewerId);
  const comments = await prisma.comment.findMany({
    where: { postId: id, parentId: null, ...commentVisibility },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: buildCommentInclude(viewerId),
  });

  const hasMore = comments.length > limit;
  const kept = hasMore ? comments.slice(0, limit) : comments;
  const nextCursor = hasMore ? kept[kept.length - 1].id : null;

  const replies =
    kept.length > 0
      ? await prisma.comment.findMany({
          where: {
            parentId: { in: kept.map((comment) => comment.id) },
            ...commentVisibility,
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          include: buildCommentInclude(viewerId),
        })
      : [];
  const repliesByParent = new Map<string, typeof replies>();
  for (const reply of replies) {
    const siblings = repliesByParent.get(reply.parentId!) ?? [];
    siblings.push(reply);
    repliesByParent.set(reply.parentId!, siblings);
  }

  const items: CommentItem[] = kept.map((comment) => ({
    ...serializeComment(comment, viewerId),
    replies: (repliesByParent.get(comment.id) ?? [])
      .slice(0, 2)
      .map((reply) => serializeComment(reply, viewerId)),
  }));

  return NextResponse.json({ items, nextCursor });
}

// POST /api/posts/[id]/comments — add a comment or reply
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;
  const { id } = await params;

  const limit = rateLimit(`comment:create:${viewerId}`, CONTENT_RATE_LIMIT);
  if (limit.limited) {
    return NextResponse.json(
      { error: "Too many comments. Please slow down." },
      { status: 429 },
    );
  }

  const post = await findViewablePost(id, viewerId);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createCommentSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }
  const { body, parentId } = parsed.data;

  let parentAuthorId: string | null = null;
  if (parentId) {
    const parent = await findViewableComment(parentId, viewerId);
    if (!parent || parent.postId !== id || parent.parentId !== null) {
      return NextResponse.json(
        { error: "Invalid reply target" },
        { status: 400 },
      );
    }
    parentAuthorId = parent.authorId;
  }

  const comment = await prisma.comment.create({
    data: {
      postId: id,
      authorId: viewerId,
      parentId: parentId ?? null,
      body,
    },
    include: buildCommentInclude(viewerId),
  });

  if (parentId) {
    await notify({
      recipientId: parentAuthorId!,
      actorId: viewerId,
      type: "COMMENT_REPLY",
      postId: id,
      commentId: comment.id,
    });
  } else {
    await notify({
      recipientId: post.authorId,
      actorId: viewerId,
      type: "COMMENT",
      postId: id,
      commentId: comment.id,
    });
  }

  await notifyMentions({
    text: body,
    actorId: viewerId,
    postId: id,
    commentId: comment.id,
  });

  return NextResponse.json(
    { comment: serializeComment(comment, viewerId) },
    { status: 201 },
  );
}
