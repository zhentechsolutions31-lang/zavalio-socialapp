import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { notificationVisibilityWhere } from "@/src/lib/notifications";

// GET /api/notifications/unread-count — unread badge count
export async function GET() {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await prisma.notification.count({
    where: { ...notificationVisibilityWhere(viewerId), isRead: false },
  });

  return NextResponse.json({ count });
}
