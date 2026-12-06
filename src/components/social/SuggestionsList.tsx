"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import type { FollowState } from "@/src/components/social/FollowButton";
import { UserListItem } from "@/src/components/social/UserListItem";
import { apiGet } from "@/src/lib/api";
import {
  dismissSuggestion,
  getSuggestionDismissalsServerSnapshot,
  getSuggestionDismissalsSnapshot,
  subscribeToSuggestionDismissals,
} from "@/src/lib/suggestion-dismissals";
import type { SuggestedUserDTO } from "@/src/types";

interface SuggestionsListProps {
  variant: "rail" | "page";
}

export function SuggestionsList({ variant }: SuggestionsListProps) {
  const queryClient = useQueryClient();
  const dismissed = useSyncExternalStore(
    subscribeToSuggestionDismissals,
    getSuggestionDismissalsSnapshot,
    getSuggestionDismissalsServerSnapshot,
  );
  const queryKey = ["suggestions", variant] as const;
  const query = useQuery({
    queryKey,
    queryFn: () =>
      apiGet<{ suggestions: SuggestedUserDTO[] }>(
        `/api/users/suggestions?limit=${variant === "rail" ? 5 : 20}`,
      ),
  });

  const suggestions = useMemo(() => {
    const hidden = new Set(dismissed);
    return (query.data?.suggestions ?? []).filter(
      (user) => !hidden.has(user.id),
    );
  }, [dismissed, query.data]);

  function handleStateChange(userId: string, state: FollowState) {
    queryClient.setQueryData<{ suggestions: SuggestedUserDTO[] }>(
      queryKey,
      (current) =>
        current
          ? {
              ...current,
              suggestions: current.suggestions.map((user) =>
                user.id === userId
                  ? {
                      ...user,
                      isFollowedByMe: state === "following",
                      hasPendingRequest: state === "requested",
                    }
                  : user,
              ),
            }
          : current,
    );
  }

  return (
    <section
      className={
        variant === "rail"
          ? "border-border bg-card overflow-hidden rounded-2xl border"
          : "border-border bg-card border-y"
      }
    >
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="text-sm font-semibold">
          {variant === "rail" ? "Suggested for you" : "People you may know"}
        </h2>
        {variant === "rail" && (
          <Link
            href="/suggestions"
            className="text-primary flex items-center gap-1 text-xs font-medium hover:underline"
          >
            See all <ArrowRight className="size-3" />
          </Link>
        )}
      </div>

      {query.isLoading ? (
        <div
          className="divide-border divide-y"
          aria-label="Loading suggestions"
        >
          {Array.from({ length: variant === "rail" ? 3 : 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <div className="bg-muted size-10 animate-pulse rounded-full" />
              <div className="space-y-2">
                <div className="bg-muted h-3 w-28 animate-pulse rounded" />
                <div className="bg-muted h-2.5 w-20 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="px-4 py-6 text-center">
          <p className="text-muted-foreground text-sm">
            Couldn&apos;t load suggestions.
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-primary mt-2 text-xs font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <Users className="text-muted-foreground mx-auto mb-2 size-6" />
          <p className="text-sm font-medium">You&apos;re all caught up</p>
          <p className="text-muted-foreground mt-1 text-xs">
            New suggestions will appear as your network grows.
          </p>
        </div>
      ) : (
        <div className="divide-border divide-y">
          {suggestions.map((user) => (
            <UserListItem
              key={user.id}
              user={user}
              onStateChange={handleStateChange}
              onDismiss={() => dismissSuggestion(user.id)}
              subtitle={
                user.mutualCount > 0
                  ? `${user.mutualCount} mutual follower${user.mutualCount === 1 ? "" : "s"}`
                  : `${user.followersCount.toLocaleString()} follower${user.followersCount === 1 ? "" : "s"}`
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
