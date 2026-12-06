import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { createStorySchema } from "@/src/lib/validations";
import { serializeStory, storyInclude, STORY_TTL_MS } from "@/src/lib/stories";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";

// POST /api/stories — create a 24h story with media
export async function POST(req: NextRequest) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createStorySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const { mediaUrl, mediaType, caption } = parsed.data;
  if (!isCloudinaryUrl(mediaUrl)) {
    return NextResponse.json({ error: "Invalid media URL" }, { status: 400 });
  }

  const now = new Date();
  const story = await prisma.story.create({
    data: {
      authorId: viewerId,
      mediaUrl,
      mediaType,
      caption: caption?.trim() ? caption.trim() : null,
      expiresAt: new Date(now.getTime() + STORY_TTL_MS),
    },
    include: storyInclude,
  });

  return NextResponse.json(
    { story: serializeStory(story, viewerId) },
    { status: 201 },
  );
}
