"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  FollowButton,
  type FollowState,
} from "@/src/components/social/FollowButton";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { Button } from "@/src/components/ui/button";
import type { UserDTO } from "@/src/types";

interface UserListItemProps {
  user: UserDTO;
  subtitle?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  onSelect?: () => void;
  onStateChange?: (userId: string, state: FollowState) => void;
  dismissLabel?: string;
}

export function UserListItem({
  user,
  subtitle,
  action,
  onDismiss,
  onSelect,
  onStateChange,
  dismissLabel = `Dismiss ${user.name}`,
}: UserListItemProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Link
        href={`/profile/${user.username}`}
        className="shrink-0"
        onClick={onSelect}
      >
        <UserAvatar
          name={user.name}
          username={user.username}
          avatarUrl={user.avatarUrl}
          size="md"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={`/profile/${user.username}`}
          onClick={onSelect}
          className="block truncate text-sm font-semibold hover:underline"
        >
          {user.name}
        </Link>
        <p className="text-muted-foreground truncate text-xs">
          @{user.username}
        </p>
        {subtitle && (
          <div className="text-muted-foreground mt-0.5 text-xs">{subtitle}</div>
        )}
      </div>
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onDismiss}
          aria-label={dismissLabel}
        >
          <X className="size-4" />
        </Button>
      )}
      {action ?? <FollowButton user={user} onStateChange={onStateChange} />}
    </div>
  );
}
