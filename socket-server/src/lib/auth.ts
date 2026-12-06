import jwt from "jsonwebtoken";

const SECRET = process.env.NEXTAUTH_SECRET;

if (!SECRET) {
  throw new Error("NEXTAUTH_SECRET environment variable is required");
}

export interface TokenPayload {
  userId: string;
  sub?: string; // NextAuth also uses sub=userId
}

/**
 * Verifies the socket auth token (either a NextAuth JWT or a short-lived
 * socket token from GET /api/socket-token — both are signed with NEXTAUTH_SECRET).
 * Returns the userId or throws.
 */
export function verifyToken(token: string): string {
  const decoded = jwt.verify(token, SECRET as string) as jwt.JwtPayload &
    TokenPayload;
  const userId = decoded.userId ?? decoded.sub;
  if (!userId) throw new Error("Token missing userId");
  return userId;
}
