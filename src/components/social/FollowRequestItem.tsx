"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { UserListItem } from "@/src/components/social/UserListItem";
import { Button } from "@/src/components/ui/button";
import { apiPost } from "@/src/lib/api";
import { timeAgo } from "@/src/lib/utils";
import type { FollowRequestDTO } from "@/src/types";

interface FollowRequestItemProps {
  request: FollowRequestDTO;
  onResponded: (requestId: string) => void;
}

export function FollowRequestItem({
  request,
  onResponded,
}: FollowRequestItemProps) {
  const [pending, setPending] = useState<"accept" | "decline" | null>(null);

  async function respond(action: "accept" | "decline") {
    if (pending) return;
    setPending(action);
    try {
      await apiPost<{ state: string }>(
        `/api/users/me/follow-requests/${request.id}/${action}`,
      );
      toast.success(
        action === "accept" ? "Follow request accepted" : "Request declined",
      );
      onResponded(request.requestId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't update request",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <UserListItem
      user={request}
      subtitle={`Requested ${timeAgo(request.requestedAt)}`}
      action={
        <div className="flex shrink-0 gap-1.5">
          <Button
            size="sm"
            disabled={pending !== null}
            onClick={() => void respond("accept")}
            aria-label={`Accept follow request from ${request.name}`}
          >
            {pending === "accept" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Check />
            )}
            Accept
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending !== null}
            onClick={() => void respond("decline")}
            aria-label={`Decline follow request from ${request.name}`}
          >
            {pending === "decline" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <X />
            )}
            Decline
          </Button>
        </div>
      }
    />
  );
}
