"use client";

import Link from "next/link";
import { useSocket } from "@/src/hooks/useSocket";
import { cn } from "@/src/lib/utils";
import { ThemeToggle } from "@/src/components/layout/ThemeToggle";

export function TopBar() {
  const { socketStatus } = useSocket();

  return (
    <header className="sticky top-0 z-40 flex h-14 w-full items-center border-b border-border bg-background/80 backdrop-blur-sm px-4 lg:hidden">
      {/* Logo */}
      <Link
        href="/feed"
        className="text-xl font-bold text-brand-gradient mr-auto"
        aria-label="SocialApp home"
      >
        SocialApp
      </Link>

      <div className="flex items-center gap-2">
        {/* Socket status indicator (dev only) */}
        {process.env.NODE_ENV === "development" && (
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              socketStatus === "connected"
                ? "bg-success"
                : socketStatus === "connecting"
                  ? "bg-warning animate-pulse"
                  : "bg-destructive",
            )}
            title={`Socket: ${socketStatus}`}
            aria-label={`Socket status: ${socketStatus}`}
          />
        )}
        <ThemeToggle />
      </div>
    </header>
  );
}
