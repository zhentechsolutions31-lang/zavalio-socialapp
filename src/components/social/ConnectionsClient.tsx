"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, Loader2, Search, Users, X } from "lucide-react";
import { UserListItem } from "@/src/components/social/UserListItem";
import type { FollowState } from "@/src/components/social/FollowButton";
import { Input } from "@/src/components/ui/input";
import { apiGet } from "@/src/lib/api";
import { cn } from "@/src/lib/utils";
import type { UserDTO } from "@/src/types";

type ConnectionKind = "followers" | "following";
type ConnectionsPage = {
  followers?: UserDTO[];
  following?: UserDTO[];
  nextCursor: string | null;
};

interface ConnectionsClientProps {
  username: string;
  kind: ConnectionKind;
}

function pageUrl(
  username: string,
  kind: ConnectionKind,
  query: string,
  cursor: string | null,
) {
  const params = new URLSearchParams({ limit: "20" });
  if (query) params.set("q", query);
  if (cursor) params.set("cursor", cursor);
  return `/api/users/${encodeURIComponent(username)}/${kind}?${params}`;
}

export function ConnectionsClient({ username, kind }: ConnectionsClientProps) {
  const queryClient = useQueryClient();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const queryKey = ["connections", kind, username, debouncedQuery] as const;

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timeout);
  }, [query]);

  const connectionQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<ConnectionsPage>(
        pageUrl(username, kind, debouncedQuery, pageParam as string | null),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const users = useMemo(() => {
    const seen = new Set<string>();
    return (
      connectionQuery.data?.pages.flatMap((page) =>
        (page[kind] ?? []).filter((user) => {
          if (seen.has(user.id)) return false;
          seen.add(user.id);
          return true;
        }),
      ) ?? []
    );
  }, [connectionQuery.data, kind]);

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = connectionQuery;
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void fetchNextPage();
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  function handleStateChange(userId: string, state: FollowState) {
    queryClient.setQueryData<InfiniteData<ConnectionsPage>>(
      queryKey,
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                [kind]: page[kind]?.map((user) =>
                  user.id === userId
                    ? {
                        ...user,
                        isFollowedByMe: state === "following",
                        hasPendingRequest: state === "requested",
                      }
                    : user,
                ),
              })),
            }
          : current,
    );
  }

  const title = kind === "followers" ? "Followers" : "Following";
  return (
    <div className="border-border mx-auto min-h-screen w-full max-w-[630px] border-x">
      <header className="bg-background/95 border-border sticky top-0 z-10 border-b px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href={`/profile/${username}`}
            className="hover:bg-muted rounded-full p-1"
            aria-label="Back to profile"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold">{title}</h1>
            <p className="text-muted-foreground text-xs">@{username}</p>
          </div>
        </div>
        <div className="relative mt-3">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${title.toLowerCase()}`}
            className="pr-9 pl-9"
            aria-label={`Search ${title.toLowerCase()}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2"
              aria-label="Clear search"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </header>

      {connectionQuery.isLoading ? (
        <div
          className="divide-border divide-y"
          aria-label="Loading connections"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <div className="bg-muted size-10 animate-pulse rounded-full" />
              <div className="space-y-2">
                <div className="bg-muted h-3 w-32 animate-pulse rounded" />
                <div className="bg-muted h-2.5 w-24 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : connectionQuery.isError ? (
        <div className="px-4 py-16 text-center">
          <p className="font-medium">
            Couldn&apos;t load {title.toLowerCase()}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {connectionQuery.error instanceof Error
              ? connectionQuery.error.message
              : "Please try again."}
          </p>
          <button
            type="button"
            onClick={() => void connectionQuery.refetch()}
            className="text-primary mt-4 text-sm font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : users.length === 0 ? (
        <div className="px-4 py-16 text-center">
          <Users className="text-muted-foreground mx-auto mb-3 size-8" />
          <p className="font-semibold">
            {debouncedQuery
              ? "No matching people"
              : `No ${title.toLowerCase()} yet`}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {debouncedQuery
              ? "Try a different name or username."
              : `People followed by @${username} will appear here.`}
          </p>
        </div>
      ) : (
        <div className="divide-border divide-y">
          {users.map((user) => (
            <UserListItem
              key={user.id}
              user={user}
              onStateChange={handleStateChange}
            />
          ))}
        </div>
      )}

      <div ref={loadMoreRef} className="h-12" aria-hidden />
      {isFetchingNextPage && (
        <div className="text-muted-foreground flex justify-center pb-6">
          <Loader2
            className="size-5 animate-spin"
            aria-label="Loading more people"
          />
        </div>
      )}
    </div>
  );
}
