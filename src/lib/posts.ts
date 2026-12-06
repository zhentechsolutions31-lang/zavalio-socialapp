import type { Prisma } from "@prisma/client";
import type { CommentDTO, MediaType, PostDTO, UserDTO } from "@/src/types";

// Shared Prisma selection + DTO serialization for posts/comments so every route
// returns the exact shape defined in docs/05 + src/types.

export const postAuthorSelect = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
  isPrivate: true,
  _count: { select: { posts: true, followers: true, following: true } },
} satisfies Prisma.UserSelect;

interface AuthorForSerialize {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  isPrivate: boolean;
  _count: { posts: number; followers: number; following: number };
  mutesGot?: { muterId: string }[];
}

export function serializeAuthor(author: AuthorForSerialize): UserDTO {
  return {
    id: author.id,
    name: author.name,
    username: author.username,
    avatarUrl: author.avatarUrl,
    isPrivate: author.isPrivate,
    postsCount: author._count.posts,
    followersCount: author._count.followers,
    followingCount: author._count.following,
    ...(author.mutesGot ? { isMutedByMe: author.mutesGot.length > 0 } : {}),
  };
}

interface PostForSerialize {
  id: string;
  caption: string | null;
  location: string | null;
  createdAt: Date;
  editedAt: Date | null;
  author: AuthorForSerialize;
  media: {
    id: string;
    url: string;
    type: string;
    width: number | null;
    height: number | null;
    duration: number | null;
    position: number;
  }[];
  _count: { likes: number; comments: number };
  likes?: { userId: string }[];
  savedBy?: { userId: string }[];
}

export function serializePost(
  post: PostForSerialize,
  viewerId: string | null,
): PostDTO {
  return {
    id: post.id,
    author: serializeAuthor(post.author),
    caption: post.caption,
    location: post.location,
    media: post.media.map((m) => ({
      id: m.id,
      url: m.url,
      type: m.type as MediaType,
      width: m.width,
      height: m.height,
      duration: m.duration,
      position: m.position,
    })),
    likesCount: post._count.likes,
    commentsCount: post._count.comments,
    likedByMe: viewerId
      ? (post.likes?.some((l) => l.userId === viewerId) ?? false)
      : false,
    savedByMe: viewerId
      ? (post.savedBy?.some((s) => s.userId === viewerId) ?? false)
      : false,
    createdAt: post.createdAt.toISOString(),
    editedAt: post.editedAt ? post.editedAt.toISOString() : null,
  };
}

/**
 * Standard post include. When a viewer is present we attach only their own
 * like/save row (cheap) so the serializer can compute likedByMe/savedByMe.
 */
export function buildPostInclude(viewerId: string | null) {
  const viewerFilter = viewerId ?? "";
  return {
    author: {
      select: {
        ...postAuthorSelect,
        mutesGot: {
          where: { muterId: viewerFilter },
          select: { muterId: true },
        },
      },
    },
    media: { orderBy: { position: "asc" as const } },
    _count: { select: { likes: true, comments: true } },
    likes: { where: { userId: viewerFilter }, select: { userId: true } },
    savedBy: { where: { userId: viewerFilter }, select: { userId: true } },
  };
}

// ─── Comments ────────────────────────────────────────────────────────────────

interface CommentForSerialize {
  id: string;
  body: string;
  isPinned: boolean;
  parentId: string | null;
  createdAt: Date;
  author: AuthorForSerialize;
  _count: { likes: number; replies: number };
  likes?: { userId: string }[];
}

export function serializeComment(
  comment: CommentForSerialize,
  viewerId: string | null,
): CommentDTO {
  return {
    id: comment.id,
    author: serializeAuthor(comment.author),
    body: comment.body,
    isPinned: comment.isPinned,
    parentId: comment.parentId,
    repliesCount: comment._count.replies,
    likesCount: comment._count.likes,
    likedByMe: viewerId
      ? (comment.likes?.some((l) => l.userId === viewerId) ?? false)
      : false,
    createdAt: comment.createdAt.toISOString(),
  };
}

export function buildCommentInclude(viewerId: string | null) {
  const viewerFilter = viewerId ?? "";
  return {
    author: { select: postAuthorSelect },
    _count: { select: { likes: true, replies: true } },
    likes: { where: { userId: viewerFilter }, select: { userId: true } },
  };
}
