import { NextRequest, NextResponse } from "next/server";
import { handlers } from "@/src/lib/auth";
import { getClientIp, rateLimit } from "@/src/lib/rate-limit";
import { AUTH_RATE_LIMIT } from "@/src/lib/constants";

// Sign-in attempts are POSTs (e.g. /api/auth/callback/credentials). GET is
// deliberately NOT limited: it serves /api/auth/session, which the client
// polls, and sharing the 10/min/IP budget with it would 429 legitimate
// session checks behind shared IPs/NAT.
function isRateLimited(req: NextRequest): boolean {
  return rateLimit(`auth:nextauth:${getClientIp(req)}`, AUTH_RATE_LIMIT)
    .limited;
}

export async function GET(req: NextRequest) {
  return handlers.GET(req);
}

export async function POST(req: NextRequest) {
  if (isRateLimited(req)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  return handlers.POST(req);
}
