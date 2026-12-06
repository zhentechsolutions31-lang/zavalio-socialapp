import { NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import { SignJWT } from "jose";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Server misconfiguration" }, { status: 500 });
  }

  // Short-lived JWT (1 hour) for socket auth — signed with same secret as NextAuth
  const token = await new SignJWT({ userId: session.user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));

  const socketUrl =
    process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

  return NextResponse.json({ token, socketUrl });
}
