import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import type { StoryViewerDTO } from "@/src/types";

type Params = { params: Promise<{ id: string }> };

// GET /api/stories/[id]/viewers — the story owner's viewers list.
export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const story = await prisma.story.findUnique({
    where: { id },
    select: { authorId: true },
  });
  if (!story) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }
  if (story.authorId !== viewerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const views = await prisma.storyView.findMany({
    where: { storyId: id },
    orderBy: { viewedAt: "desc" },
    include: {
      user: { select: { id: true, name: true, username: true, avatarUrl: true } },
    },
  });

  const items: StoryViewerDTO[] = views.map((view) => ({
    user: view.user,
    viewedAt: view.viewedAt.toISOString(),
  }));

  return NextResponse.json({ items });
}
