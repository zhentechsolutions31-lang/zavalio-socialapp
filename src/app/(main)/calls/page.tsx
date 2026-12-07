"use client";

import { useSession } from "next-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Trash2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { buttonVariants } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useCall } from "@/src/components/calls/CallProvider";
import { apiDelete, apiGet } from "@/src/lib/api";
import { useCallStore } from "@/src/store/useCallStore";
import { cn } from "@/src/lib/utils";
import { formatDuration } from "@/src/lib/call-utils";
import type { CallDTO } from "@/src/types";

interface CallsResponse {
  items: CallDTO[];
  nextCursor: string | null;
}

export default function CallsPage() {
  const { data: session } = useSession();
  const viewerId = session?.user?.id ?? "";
  const queryClient = useQueryClient();
  const { startCall } = useCall();
  const busy = useCallStore((state) => state.screenState !== "idle");

  const { data, isLoading } = useQuery({
    queryKey: ["calls"],
    queryFn: () => apiGet<CallsResponse>("/api/calls"),
  });

  const removeCall = useMutation({
    mutationFn: (callId: string) => apiDelete<{ ok: boolean }>(`/api/calls/${callId}`),
    onSuccess: (_result, callId) => {
      queryClient.setQueryData<CallsResponse>(["calls"], (current) =>
        current
          ? { ...current, items: current.items.filter((item) => item.id !== callId) }
          : current,
      );
    },
    onError: () => toast.error("Couldn't remove this call"),
  });

  const calls = data?.items ?? [];

  return (
    <div className="mx-auto max-w-[630px] px-4 py-6">
      <h1 className="mb-4 text-xl font-semibold">Calls</h1>

      {isLoading ? (
        <ul
          className="divide-border divide-y"
          aria-label="Loading call history"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="flex items-center gap-3 py-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
              <Skeleton className="size-9 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      ) : calls.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-muted-foreground text-sm">
            Your call history will appear here.
          </p>
          <Link
            href="/suggestions"
            className={buttonVariants({ variant: "default" })}
          >
            Find people
          </Link>
        </div>
      ) : (
        <ul className="divide-border divide-y">
          {calls.map((call) => {
            const outgoing = call.caller.id === viewerId;
            const other = outgoing ? call.callee : call.caller;
            const missed = call.status === "MISSED";
            const unanswered = missed || call.status === "CANCELLED" || call.status === "BUSY";
            const answered = call.status === "ENDED" || call.status === "ONGOING";
            const when = new Date(call.createdAt).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });
            const TypeIcon = call.type === "VIDEO" ? Video : Phone;
            const DirectionIcon =
              missed && !outgoing
                ? PhoneMissed
                : outgoing
                  ? PhoneOutgoing
                  : PhoneIncoming;
            const directionColor = missed && !outgoing
              ? "text-destructive"
              : outgoing && unanswered
                ? "text-destructive"
                : answered
                  ? "text-green-600"
                  : "text-muted-foreground";

            return (
              <li key={call.id} className="group flex items-center gap-3 py-3">
                <UserAvatar
                  name={other.name}
                  username={other.username}
                  avatarUrl={other.avatarUrl}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-medium", missed && !outgoing && "text-destructive")}>
                    {other.name}
                  </p>
                  <p className="text-muted-foreground flex items-center gap-1.5 truncate text-xs">
                    <DirectionIcon className={cn("size-3.5 shrink-0", directionColor)} />
                    <TypeIcon className="size-3.5 shrink-0" />
                    <span className="truncate">{when}</span>
                    {answered && call.durationSec ? (
                      <span>· {formatDuration(call.durationSec)}</span>
                    ) : null}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      startCall({
                        remoteUser: other,
                        type: call.type,
                        conversationId: call.conversationId,
                      })
                    }
                    aria-label={`Call ${other.name} back`}
                    className={cn(
                      "hover:bg-accent flex size-9 items-center justify-center rounded-full",
                      busy && "pointer-events-none opacity-40",
                    )}
                  >
                    <TypeIcon className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={removeCall.isPending}
                    onClick={() => removeCall.mutate(call.id)}
                    aria-label="Remove call from history"
                    className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex size-9 items-center justify-center rounded-full opacity-0 transition group-hover:opacity-100 max-sm:opacity-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
