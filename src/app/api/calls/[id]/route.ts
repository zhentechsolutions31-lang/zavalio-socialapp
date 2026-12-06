import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";

// DELETE /api/calls/[id] — remove an entry from my history view (soft hide).
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const viewerId = session?.user?.id;
  if (!viewerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const call = await prisma.call.findUnique({
    where: { id },
    select: { callerId: true, calleeId: true },
  });
  if (!call) {
    return NextResponse.json({ error: "Call not found" }, { status: 404 });
  }

  if (call.callerId === viewerId) {
    await prisma.call.update({
      where: { id },
      data: { hiddenForCaller: true },
    });
  } else if (call.calleeId === viewerId) {
    await prisma.call.update({
      where: { id },
      data: { hiddenForCallee: true },
    });
  } else {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ ok: true });
}
