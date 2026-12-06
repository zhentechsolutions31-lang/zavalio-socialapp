import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { createPostSchema } from "@/src/lib/validations";
import { buildPostInclude, serializePost } from "@/src/lib/posts";
import { syncPostHashtags, notifyMentions } from "@/src/lib/caption";
import { notify } from "@/src/lib/notify";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";
import { rateLimit } from "@/src/lib/rate-limit";
import { CONTENT_RATE_LIMIT } from "@/src/lib/constants";

// POST /api/posts — create a post with media
export async function POST(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limit = rateLimit(`post:create:${viewerId}`, CONTENT_RATE_LIMIT);
  if (limit.limited) {
    return NextResponse.json(
      { error: "Too many posts. Please slow down." },
      { status: 429 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createPostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const { caption, location, media, taggedUserIds } = parsed.data;

  const hasCaption = typeof caption === "string" && caption.trim().length > 0;
  if (!hasCaption && media.length === 0) {
    return NextResponse.json(
      { error: "Post must have text or media" },
      { status: 400 },
    );
  }

  if (media.some((m) => m.type === "VIDEO") && media.length !== 1) {
    return NextResponse.json(
      { error: "A post can contain a single video" },
      { status: 400 },
    );
  }

  for (const item of media) {
    if (!isCloudinaryUrl(item.url)) {
      return NextResponse.json({ error: "Invalid media URL" }, { status: 400 });
    }
  }

  const post = await prisma.post.create({
    data: {
      authorId: viewerId,
      caption: caption ?? null,
      location: location ?? null,
      media: {
        create: media.map((m, position) => ({
          url: m.url,
          type: m.type,
          width: m.width ?? null,
          height: m.height ?? null,
          duration: m.duration ?? null,
          position,
        })),
      },
    },
    select: { id: true },
  });

  await syncPostHashtags(post.id, caption);

  const taggedIds = [...new Set(taggedUserIds ?? [])].filter(
    (id) => id !== viewerId,
  );
  if (taggedIds.length > 0) {
    const taggedUsers = await prisma.user.findMany({
      where: { id: { in: taggedIds } },
      select: { id: true },
    });
    await Promise.all(
      taggedUsers.map((u) =>
        notify({
          recipientId: u.id,
          actorId: viewerId,
          type: "TAG",
          postId: post.id,
        }),
      ),
    );
  }

  await notifyMentions({ text: caption, actorId: viewerId, postId: post.id });

  const created = await prisma.post.findUniqueOrThrow({
    where: { id: post.id },
    include: buildPostInclude(viewerId),
  });

  return NextResponse.json(
    { post: serializePost(created, viewerId) },
    { status: 201 },
  );
}
