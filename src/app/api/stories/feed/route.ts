import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { getStoryFeed } from "@/src/lib/stories";

// GET /api/stories/feed — active stories grouped by author (own first).
export async function GET() {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await getStoryFeed(viewerId);
  return NextResponse.json({ items });
}
