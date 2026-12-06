import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/src/lib/prisma";
import { signupSchema } from "@/src/lib/validations";

// Rate limiting: simple in-memory per-IP window (10 req/min per docs/01)
const ipWindows = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const window = ipWindows.get(ip);
  if (!window || now > window.resetAt) {
    ipWindows.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  if (window.count >= 10) return true;
  window.count++;
  return false;
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";

  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation error" },
      { status: 400 },
    );
  }

  const { name, username, email, password, dateOfBirth, gender } = parsed.data;

  // Uniqueness checks — report which field conflicts (409 per docs/05)
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { username: username.toLowerCase() },
        { email: email.toLowerCase() },
      ],
    },
    select: { username: true, email: true },
  });

  if (existing) {
    if (existing.username === username.toLowerCase()) {
      return NextResponse.json(
        { error: "Username is already taken" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Email is already registered" },
      { status: 409 },
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name,
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      passwordHash,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
      gender: gender ?? undefined,
    },
    select: {
      id: true,
      name: true,
      username: true,
      avatarUrl: true,
      isPrivate: true,
    },
  });

  // No email verification — account is active immediately
  return NextResponse.json(
    {
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isPrivate: user.isPrivate,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
      },
    },
    { status: 201 },
  );
}
