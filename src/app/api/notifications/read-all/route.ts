import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";

// POST /api/notifications/read-all — mark every notification read
export async function POST() {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await prisma.notification.updateMany({
    where: { recipientId: viewerId, isRead: false },
    data: { isRead: true },
  });

  return NextResponse.json({ ok: true });
}
