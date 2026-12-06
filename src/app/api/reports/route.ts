import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";

const reportSchema = z.object({
  targetType: z.enum(["POST", "USER", "MESSAGE", "COMMENT"]),
  targetId: z.string().min(1),
  reason: z.string().min(1).max(100),
  details: z.string().max(2000).optional(),
});

// POST /api/reports — file a report against a post/user/message/comment
export async function POST(req: NextRequest) {
  const session = await auth();
  const reporterId = session?.user?.id;
  if (!reporterId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  await prisma.report.create({
    data: {
      reporterId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: parsed.data.details ?? null,
    },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
