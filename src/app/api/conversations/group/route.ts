import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { isCloudinaryUrl } from "@/src/lib/cloudinary";
import {
  conversationInclude,
  emitConversationUpdate,
  serializeConversation,
} from "@/src/lib/chat";
import { createGroupSchema } from "@/src/lib/validations";

// POST /api/conversations/group
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewerId = session.user.id;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createGroupSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }
  const { name, photoUrl } = parsed.data;
  if (photoUrl && !isCloudinaryUrl(photoUrl)) {
    return NextResponse.json({ error: "Invalid group photo" }, { status: 400 });
  }
  const memberIds = [...new Set(parsed.data.memberIds)].filter(
    (id) => id !== viewerId,
  );
  if (memberIds.length > 49) {
    return NextResponse.json(
      { error: "Groups can have at most 50 members" },
      { status: 400 },
    );
  }

  const users = await prisma.user.findMany({
    where: { id: { in: memberIds }, isDeactivated: false },
    select: { id: true },
  });
  if (users.length !== memberIds.length) {
    return NextResponse.json(
      { error: "One or more members are unavailable" },
      { status: 400 },
    );
  }
  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: { in: memberIds } },
        { blockerId: { in: memberIds }, blockedId: viewerId },
      ],
    },
    select: { blockerId: true },
  });
  if (blocked) {
    return NextResponse.json(
      { error: "A selected member is blocked" },
      { status: 403 },
    );
  }

  const conversation = await prisma.conversation.create({
    data: {
      isGroup: true,
      name: name.trim(),
      photoUrl: photoUrl ?? null,
      createdById: viewerId,
      lastMessageAt: new Date(),
      participants: {
        create: [
          { userId: viewerId, role: "ADMIN" },
          ...memberIds.map((userId) => ({ userId, role: "MEMBER" as const })),
        ],
      },
      messages: {
        create: {
          senderId: viewerId,
          type: "SYSTEM",
          body: `Group "${name.trim()}" created`,
          clientTempId: `system-${crypto.randomUUID()}`,
        },
      },
    },
    include: conversationInclude,
  });

  const dto = await serializeConversation(conversation, viewerId);
  await emitConversationUpdate(conversation.id);
  return NextResponse.json({ conversation: dto }, { status: 201 });
}
