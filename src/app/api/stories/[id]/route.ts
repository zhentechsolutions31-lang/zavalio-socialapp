import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";

type Params = { params: Promise<{ id: string }> };

// DELETE /api/stories/[id] — delete a story (owner only).
export async function DELETE(_req: NextRequest, { params }: Params) {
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

  await prisma.story.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
