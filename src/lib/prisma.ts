import { PrismaClient } from "@prisma/client";

// Singleton Prisma client — prevents exhausting connection pool in development
// due to Next.js hot-reload creating multiple instances.
declare global {
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.prismaGlobal = prisma;
}
