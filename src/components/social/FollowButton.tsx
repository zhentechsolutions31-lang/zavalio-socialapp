"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { apiDelete, apiPost } from "@/src/lib/api";
import type { UserDTO } from "@/src/types";

export type FollowState = "follow" | "following" | "requested" | "follow-back";

interface FollowButtonProps {
  user: Pick<
    UserDTO,
    | "id"
    | "name"
    | "username"
    | "isPrivate"
    | "isFollowedByMe"
    | "isFollowingMe"
    | "hasPendingRequest"
    | "isBlocked"
  >;
  size?: "sm" | "default";
  className?: string;
  onStateChange?: (userId: string, state: FollowState) => void;
}

export function FollowButton({
  user,
  size = "sm",
  className,
  onStateChange,
}: FollowButtonProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const initialState: FollowState = user.hasPendingRequest
    ? "requested"
    : user.isFollowedByMe
      ? "following"
      : user.isFollowingMe
        ? "follow-back"
        : "follow";
  const [state, setState] = useState<FollowState>(initialState);
  const [pending, setPending] = useState(false);
  const [previousUser, setPreviousUser] = useState(user);

  if (
    previousUser.id !== user.id ||
    previousUser.isFollowedByMe !== user.isFollowedByMe ||
    previousUser.isFollowingMe !== user.isFollowingMe ||
    previousUser.hasPendingRequest !== user.hasPendingRequest
  ) {
    setPreviousUser(user);
    setState(initialState);
  }

  if (session?.user?.id === user.id || user.isBlocked) return null;

  function updateState(next: FollowState) {
    setState(next);
    onStateChange?.(user.id, next);
  }

  async function invalidateSocialQueries() {
    for (const queryKey of [
      ["feed"],
      ["suggestions"],
      ["connections"],
      ["user-search"],
      ["follow-requests"],
      ["notifications"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
    router.refresh();
  }

  async function follow() {
    if (pending) return;
    const previous = state;
    updateState(user.isPrivate ? "requested" : "following");
    setPending(true);
    try {
      const result = await apiPost<{ state: "following" | "requested" }>(
        `/api/users/${user.id}/follow`,
      );
      updateState(result.state);
      if (result.state === "requested") {
        toast.success(`Follow request sent to @${user.username}`);
      }
      await invalidateSocialQueries();
    } catch (error) {
      updateState(previous);
      toast.error(
        error instanceof Error ? error.message : "Couldn't update follow",
      );
    } finally {
      setPending(false);
    }
  }

  async function unfollow() {
    if (pending) return;
    const previous = state;
    updateState(user.isFollowingMe ? "follow-back" : "follow");
    setPending(true);
    try {
      await apiDelete<{ state: "unfollowed" }>(`/api/users/${user.id}/follow`);
      await invalidateSocialQueries();
    } catch (error) {
      updateState(previous);
      toast.error(
        error instanceof Error ? error.message : "Couldn't update follow",
      );
    } finally {
      setPending(false);
    }
  }

  if (state === "following") {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size={size}
              className={className}
              disabled={pending}
              aria-label={`Following ${user.name}. Open follow options`}
            >
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              Following
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-36">
          <DropdownMenuItem
            variant="destructive"
            disabled={pending}
            onClick={() => void unfollow()}
          >
            <UserPlus className="rotate-45" />
            Unfollow
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const label =
    state === "requested"
      ? "Requested"
      : state === "follow-back"
        ? "Follow back"
        : "Follow";
  return (
    <Button
      size={size}
      variant={state === "requested" ? "outline" : "default"}
      className={className}
      disabled={pending}
      onClick={() => void (state === "requested" ? unfollow() : follow())}
      aria-label={
        state === "requested"
          ? `Cancel follow request to ${user.name}`
          : `${label} ${user.name}`
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <UserPlus />}
      {label}
    </Button>
  );
}
