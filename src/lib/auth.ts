import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { CredentialsSignin } from "next-auth";
import { prisma } from "@/src/lib/prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { NextAuthConfig } from "next-auth";

/** Thrown when a valid password is used on a deactivated account. */
class AccountDeactivatedError extends CredentialsSignin {
  code = "account_deactivated";
}

const credentialsSchema = z.object({
  identifier: z.string().min(1), // email or username
  password: z.string().min(1),
});

export const authConfig: NextAuthConfig = {
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        identifier: { label: "Email or Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { identifier, password } = parsed.data;

        // Find by email OR username (case-insensitive username per PRD)
        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { email: identifier.toLowerCase() },
              { username: identifier.toLowerCase() },
            ],
          },
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            passwordHash: true,
            avatarUrl: true,
            isDeactivated: true,
          },
        });

        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        // Valid credentials but the account was deactivated — surface a clear
        // message instead of the generic invalid-credentials error.
        if (user.isDeactivated) throw new AccountDeactivatedError();

        // Never return passwordHash to the session
        return {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          avatarUrl: user.avatarUrl,
        };
      },
    }),
  ],

  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 }, // 30 days

  callbacks: {
    jwt({ token, user }) {
      if (user) {
        // user is only populated on first sign-in; persist to token
        token.id = user.id;
        // `user` from authorize may have extra fields
        const u = user as typeof user & {
          username?: string;
          avatarUrl?: string | null;
        };
        token.username = u.username ?? "";
        token.avatarUrl = u.avatarUrl ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (token) {
        session.user.id = token.id as string;
        session.user.username = token.username as string;
        session.user.avatarUrl = (token.avatarUrl as string | null) ?? null;
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
