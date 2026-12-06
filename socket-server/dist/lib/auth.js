"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyToken = verifyToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const SECRET = process.env.NEXTAUTH_SECRET;
if (!SECRET) {
    throw new Error("NEXTAUTH_SECRET environment variable is required");
}
/**
 * Verifies the socket auth token (either a NextAuth JWT or a short-lived
 * socket token from GET /api/socket-token — both are signed with NEXTAUTH_SECRET).
 * Returns the userId or throws.
 */
function verifyToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, SECRET);
    const userId = decoded.userId ?? decoded.sub;
    if (!userId)
        throw new Error("Token missing userId");
    return userId;
}
//# sourceMappingURL=auth.js.map