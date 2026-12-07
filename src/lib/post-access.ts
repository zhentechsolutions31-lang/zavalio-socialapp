import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { canViewUserPosts, isBlockedBetween } from "@/src/lib/visibility";

export const postAccessSelect = {
  authorId: true,
  author: {
    select: { id: true, isPrivate: true, isDeactivated: true },
  },
} satisfies Prisma.PostSelect;

export const commentAccessSelect = {
  id: true,
  authorId: true,
  postId: true,
  parentId: true,
  body: true,
  author: {
    select: { id: true, isDeactivated: true },
  },
  post: { select: postAccessSelect },
} satisfies Prisma.CommentSelect;

export type PostAccess = Prisma.PostGetPayload<{
  select: typeof postAccessSelect;
}>;

export type CommentAccess = Prisma.CommentGetPayload<{
  select: typeof commentAccessSelect;
}>;

/** A post is unavailable when its author is deactivated or privacy/block rules deny it. */
export async function canViewPost(
  viewerId: string | null,
  post: Pick<PostAccess, "authorId" | "author">,
): Promise<boolean> {
  if (post.author.isDeactivated) return false;
  return canViewUserPosts(viewerId, post.author.id, post.author.isPrivate);
}

/** Comments inherit post visibility and are also hidden when their author is unavailable. */
export async function canViewComment(
  viewerId: string | null,
  comment: CommentAccess,
): Promise<boolean> {
  if (comment.author.isDeactivated || comment.post.author.isDeactivated) {
    return false;
  }
  if (!(await canViewPost(viewerId, comment.post))) return false;
  if (!viewerId || viewerId === comment.author.id) return true;
  return !(await isBlockedBetween(viewerId, comment.author.id));
}

export async function findViewablePost(
  postId: string,
  viewerId: string | null,
): Promise<PostAccess | null> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: postAccessSelect,
  });
  if (!post || !(await canViewPost(viewerId, post))) return null;
  return post;
}

export async function findViewableComment(
  commentId: string,
  viewerId: string | null,
): Promise<CommentAccess | null> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: commentAccessSelect,
  });
  if (!comment || !(await canViewComment(viewerId, comment))) return null;
  return comment;
}

export async function getExcludedAuthorIds(
  viewerId: string | null,
  includeMuted: boolean,
): Promise<string[]> {
  if (!viewerId) return [];
  const [blocks, mutes] = await Promise.all([
    prisma.block.findMany({
      where: {
        OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
      },
      select: { blockerId: true, blockedId: true },
    }),
    includeMuted
      ? prisma.mute.findMany({
          where: { muterId: viewerId },
          select: { mutedId: true },
        })
      : Promise.resolve<{ mutedId: string }[]>([]),
  ]);
  return [
    ...new Set([
      ...blocks.map((block) =>
        block.blockerId === viewerId ? block.blockedId : block.blockerId,
      ),
      ...mutes.map((mute) => mute.mutedId),
    ]),
  ];
}

/**
 * Build a Post where clause for lists so filtering happens before cursor
 * pagination. Private posts are visible to their owner and accepted followers;
 * blocked and deactivated authors are excluded, with mutes optional for feeds.
 */
export async function buildVisiblePostWhere(
  viewerId: string | null,
  options: { includePrivate?: boolean; includeMuted?: boolean } = {},
): Promise<Prisma.PostWhereInput> {
  const { includePrivate = true, includeMuted = false } = options;
  const [hidden, following] = await Promise.all([
    getExcludedAuthorIds(viewerId, includeMuted),
    viewerId && includePrivate
      ? prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true },
        })
      : Promise.resolve<{ followingId: string }[]>([]),
  ]);

  const where: Prisma.PostWhereInput = {
    author: { isDeactivated: false },
    ...(hidden.length > 0 ? { authorId: { notIn: hidden } } : {}),
  };

  if (!includePrivate) {
    where.author = { isPrivate: false, isDeactivated: false };
    return where;
  }

  const access: Prisma.PostWhereInput[] = [{ author: { isPrivate: false } }];
  if (viewerId) access.push({ authorId: viewerId });

  const privateAuthorIds = following.map((follow) => follow.followingId);
  if (privateAuthorIds.length > 0) {
    access.push({
      authorId: { in: privateAuthorIds },
      author: { isPrivate: true },
    });
  }
  where.OR = access;
  return where;
}

/** Comment-list counterpart to buildVisiblePostWhere. */
export async function buildVisibleCommentWhere(
  viewerId: string | null,
): Promise<Prisma.CommentWhereInput> {
  const hidden = await getExcludedAuthorIds(viewerId, false);
  return {
    author: { isDeactivated: false },
    ...(hidden.length > 0 ? { authorId: { notIn: hidden } } : {}),
  };
}
