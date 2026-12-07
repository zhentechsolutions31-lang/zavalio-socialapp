import "server-only";
import { prisma } from "@/src/lib/prisma";
import { notify } from "@/src/lib/notify";

// ─── Hashtag + @mention parsing (docs/02 §C8) ────────────────────────────────

export function extractHashtags(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const re = /#([a-zA-Z0-9_]{1,50})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

export function extractMentions(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const re = /@([a-zA-Z0-9._]{3,30})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

/** Replace a post's hashtag links (syncs the Hashtag + PostHashtag join rows). */
export async function syncPostHashtags(
  postId: string,
  caption: string | null | undefined,
): Promise<void> {
  const tags = extractHashtags(caption);
  await prisma.postHashtag.deleteMany({ where: { postId } });
  for (const tag of tags) {
    const hashtag = await prisma.hashtag.upsert({
      where: { tag },
      create: { tag },
      update: {},
      select: { id: true },
    });
    await prisma.postHashtag
      .create({ data: { postId, hashtagId: hashtag.id } })
      .catch(() => {
        // unique race — already linked
      });
  }
}

/** Resolve @mentioned usernames in a caption/body to user ids. */
export async function resolveMentions(
  text: string | null | undefined,
): Promise<{ id: string; username: string }[]> {
  const usernames = extractMentions(text);
  if (usernames.length === 0) return [];
  return prisma.user.findMany({
    where: { username: { in: usernames }, isDeactivated: false },
    select: { id: true, username: true },
  });
}

/** Create MENTION notifications for everyone @mentioned. */
export async function notifyMentions(opts: {
  text: string | null | undefined;
  actorId: string;
  postId?: string | null;
  commentId?: string | null;
  /** Usernames already notified for this text — skip them (edits). */
  excludeUsernames?: string[];
}): Promise<void> {
  const users = await resolveMentions(opts.text);
  const excluded = new Set(opts.excludeUsernames ?? []);
  await Promise.all(
    users
      .filter((u) => !excluded.has(u.username))
      .map((u) =>
        notify({
          recipientId: u.id,
          actorId: opts.actorId,
          type: "MENTION",
          postId: opts.postId ?? null,
          commentId: opts.commentId ?? null,
        }),
      ),
  );
}
