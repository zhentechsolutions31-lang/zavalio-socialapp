import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { canViewStory } from "@/src/lib/stories";

type Params = { params: Promise<{ id: string }> };

// POST /api/stories/[id]/view — mark a story as seen (ring turns zinc).
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const story = await prisma.story.findUnique({
    where: { id },
    select: { authorId: true, expiresAt: true },
  });
  if (!story || !(await canViewStory(viewerId, story))) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }

  if (story.authorId !== viewerId) {
    await prisma.storyView.upsert({
      where: { storyId_userId: { storyId: id, userId: viewerId } },
      create: { storyId: id, userId: viewerId },
      update: {},
    });
  }

  return NextResponse.json({ ok: true, viewedByMe: true });
}
