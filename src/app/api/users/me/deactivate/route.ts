import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";

// POST /api/users/me/deactivate — soft-disable the account.
// The account is hidden from the graph and login is blocked; data is retained.
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { isDeactivated: true },
  });

  return NextResponse.json({ ok: true });
}
