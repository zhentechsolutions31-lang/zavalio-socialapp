export interface TokenPayload {
    userId: string;
    sub?: string;
}
/**
 * Verifies the socket auth token (either a NextAuth JWT or a short-lived
 * socket token from GET /api/socket-token — both are signed with NEXTAUTH_SECRET).
 * Returns the userId or throws.
 */
export declare function verifyToken(token: string): string;
