import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import {
  findMembership,
  messageInclude,
  serializeMessage,
  visibleMessageWhere,
} from "@/src/lib/chat";

type Params = { params: Promise<{ id: string }> };

// GET /api/conversations/[id]/messages/search?q=
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const access = await findMembership(id, session.user.id);
  if (!access) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 },
    );
  }
  const query = (new URL(req.url).searchParams.get("q") ?? "")
    .trim()
    .slice(0, 100);
  if (!query) return NextResponse.json({ items: [] });

  const messages = await prisma.message.findMany({
    where: {
      conversationId: id,
      ...visibleMessageWhere(access.participant),
      deletedForEveryoneAt: null,
      OR: [{ body: { contains: query } }, { mediaName: { contains: query } }],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    include: messageInclude,
  });
  return NextResponse.json({
    items: messages.map((message) =>
      serializeMessage(message, access.participant),
    ),
  });
}
