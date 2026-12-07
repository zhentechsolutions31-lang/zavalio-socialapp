"use client";

import { useMemo } from "react";
import { cn } from "@/src/lib/utils";
import Image from "next/image";

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  username?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_MAP = {
  xs: { px: 24, cls: "h-6 w-6 text-[10px]" },
  sm: { px: 32, cls: "h-8 w-8 text-xs" },
  md: { px: 40, cls: "h-10 w-10 text-sm" },
  lg: { px: 56, cls: "h-14 w-14 text-base" },
  xl: { px: 80, cls: "h-20 w-20 text-xl" },
} as const;

// Generate a stable background color from the username/name.
// Teal/blue family only, per the Tagged design system (brand teal #00838F,
// gradient blues #009688/#0F68A9, info blue #0270C9, plus success greens).
function colorFromString(s: string): string {
  const palette = [
    "bg-teal-800",
    "bg-teal-700",
    "bg-teal-600",
    "bg-[#00838F]",
    "bg-teal-500",
    "bg-cyan-800",
    "bg-cyan-700",
    "bg-cyan-600",
    "bg-[#0270C9]",
    "bg-[#0F68A9]",
    "bg-blue-800",
    "bg-blue-700",
    "bg-blue-600",
    "bg-emerald-700",
    "bg-green-700",
  ];
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function UserAvatar({
  name,
  avatarUrl,
  username,
  size = "md",
  className,
}: UserAvatarProps) {
  const { px, cls } = SIZE_MAP[size];
  const initials = useMemo(() => getInitials(name || "?"), [name]);
  const bgColor = useMemo(
    () => colorFromString(username ?? name ?? "user"),
    [username, name],
  );

  if (avatarUrl) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-full",
          cls,
          className,
        )}
      >
        <Image
          src={avatarUrl}
          alt={name}
          fill
          sizes={`${px}px`}
          className="object-cover"
          unoptimized={avatarUrl.startsWith("blob:")}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "shrink-0 rounded-full flex items-center justify-center font-semibold text-white select-none",
        cls,
        bgColor,
        className,
      )}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
