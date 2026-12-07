import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/src/lib/prisma";
import { signupSchema } from "@/src/lib/validations";
import { getClientIp, rateLimit } from "@/src/lib/rate-limit";
import { AUTH_RATE_LIMIT } from "@/src/lib/constants";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  if (rateLimit(`auth:signup:${ip}`, AUTH_RATE_LIMIT).limited) {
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
        { error: "Username is already taken", field: "username" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Email is already registered", field: "email" },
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
