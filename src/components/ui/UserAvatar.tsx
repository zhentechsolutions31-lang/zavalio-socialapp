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

// Generate a stable background color from the username/name
function colorFromString(s: string): string {
  const palette = [
    "bg-red-500",
    "bg-orange-500",
    "bg-amber-500",
    "bg-yellow-500",
    "bg-lime-500",
    "bg-green-500",
    "bg-emerald-500",
    "bg-teal-500",
    "bg-cyan-500",
    "bg-sky-500",
    "bg-blue-500",
    "bg-indigo-500",
    "bg-violet-500",
    "bg-purple-500",
    "bg-fuchsia-500",
    "bg-pink-500",
    "bg-rose-500",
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
