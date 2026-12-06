import "server-only";
import { prisma } from "@/src/lib/prisma";
import { postAuthorSelect, serializeAuthor } from "@/src/lib/posts";
import { getHiddenUserIds } from "@/src/lib/visibility";
import type { MediaType, StoryDTO, StoryFeedItem } from "@/src/types";

/** Stories live for 24 hours. */
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

export const storyInclude = {
  author: { select: postAuthorSelect },
  views: { select: { userId: true } },
  _count: { select: { views: true } },
} as const;

type StoryForSerialize = {
  id: string;
  authorId: string;
  mediaUrl: string;
  mediaType: string;
  caption: string | null;
  createdAt: Date;
  expiresAt: Date;
  author: Parameters<typeof serializeAuthor>[0];
  views?: { userId: string }[];
  _count?: { views: number };
};

export function serializeStory(
  story: StoryForSerialize,
  viewerId: string | null,
): StoryDTO {
  const viewedByMe = viewerId
    ? (story.views?.some((view) => view.userId === viewerId) ?? false)
    : false;
  return {
    id: story.id,
    author: serializeAuthor(story.author),
    mediaUrl: story.mediaUrl,
    mediaType: story.mediaType as MediaType,
    caption: story.caption,
    createdAt: story.createdAt.toISOString(),
    expiresAt: story.expiresAt.toISOString(),
    viewsCount: story._count?.views ?? 0,
    // Your own stories never render with an "unseen" ring.
    viewedByMe: story.authorId === viewerId ? true : viewedByMe,
  };
}

/**
 * Active stories the viewer may see: their own plus the people they follow,
 * excluding anyone they blocked/muted or who blocked them (docs/02 §H).
 * Grouped by author — own group first, then unseen authors, then seen.
 */
export async function getStoryFeed(viewerId: string): Promise<StoryFeedItem[]> {
  const [hidden, following] = await Promise.all([
    getHiddenUserIds(viewerId),
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
  ]);

  const authorIds = [...new Set([viewerId, ...following.map((f) => f.followingId)])]
    .filter((id) => !hidden.includes(id));

  const stories = await prisma.story.findMany({
    where: {
      authorId: { in: authorIds },
      expiresAt: { gt: new Date() },
      author: { isDeactivated: false },
    },
    orderBy: { createdAt: "asc" },
    include: storyInclude,
  });

  const groups = new Map<string, StoryFeedItem>();
  for (const story of stories) {
    const dto = serializeStory(story, viewerId);
    const group = groups.get(story.authorId);
    if (group) {
      group.stories.push(dto);
      if (!dto.viewedByMe) group.hasUnseen = true;
    } else {
      groups.set(story.authorId, {
        author: dto.author,
        stories: [dto],
        hasUnseen: story.authorId === viewerId ? false : !dto.viewedByMe,
      });
    }
  }

  const items = [...groups.values()];
  const own = items.filter((item) => item.author.id === viewerId);
  const rest = items.filter((item) => item.author.id !== viewerId);

  const latest = (item: StoryFeedItem) =>
    new Date(item.stories[item.stories.length - 1]?.createdAt ?? 0).getTime();

  rest.sort((a, b) => {
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return latest(b) - latest(a);
  });

  return [...own, ...rest];
}

/** Whether the viewer is allowed to see (and view) a story. */
export async function canViewStory(
  viewerId: string,
  story: { authorId: string; expiresAt: Date },
): Promise<boolean> {
  if (story.authorId === viewerId) return true;
  if (story.expiresAt.getTime() <= Date.now()) return false;
  const [hidden, follow] = await Promise.all([
    getHiddenUserIds(viewerId),
    prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: story.authorId,
        },
      },
      select: { followerId: true },
    }),
  ]);
  return !hidden.includes(story.authorId) && Boolean(follow);
}
