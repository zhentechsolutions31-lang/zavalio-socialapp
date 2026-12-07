"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Hash, Loader2, Search, SearchX, X } from "lucide-react";
import type { FollowState } from "@/src/components/social/FollowButton";
import { UserListItem } from "@/src/components/social/UserListItem";
import { Input } from "@/src/components/ui/input";
import { apiGet } from "@/src/lib/api";
import { cn } from "@/src/lib/utils";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearchesServerSnapshot,
  getRecentSearchesSnapshot,
  removeRecentSearch,
  subscribeToRecentSearches,
} from "@/src/lib/recent-searches";
import type { HashtagResultDTO, UserDTO } from "@/src/types";

interface SearchResponse {
  users: UserDTO[];
  hashtags: HashtagResultDTO[];
}

export function SearchClient() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const recentSearches = useSyncExternalStore(
    subscribeToRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot,
  );

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timeout);
  }, [query]);

  const searchQuery = useQuery({
    queryKey: ["user-search", debouncedQuery],
    queryFn: () =>
      apiGet<SearchResponse>(
        `/api/users/search?q=${encodeURIComponent(debouncedQuery)}&limit=20`,
      ),
    enabled: debouncedQuery.length > 0,
  });

  const users = useMemo(() => {
    const seen = new Set<string>();
    return (searchQuery.data?.users ?? []).filter((user) => {
      if (seen.has(user.id)) return false;
      seen.add(user.id);
      return true;
    });
  }, [searchQuery.data]);
  const hashtags = searchQuery.data?.hashtags ?? [];
  const hasResults = users.length > 0 || hashtags.length > 0;

  function remember(value: string) {
    addRecentSearch(value);
  }

  function handleStateChange(userId: string, state: FollowState) {
    queryClient.setQueryData<SearchResponse>(
      ["user-search", debouncedQuery],
      (current) =>
        current
          ? {
              ...current,
              users: current.users.map((user) =>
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
    <div className="border-border mx-auto min-h-screen w-full max-w-[630px] border-x">
      <header className="bg-background/95 border-border sticky top-0 z-10 border-b px-4 py-4 backdrop-blur">
        <h1 className="mb-3 text-xl font-semibold">Search</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            remember(query);
          }}
          className="relative"
        >
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people or #hashtags"
            className="pr-16 pl-9"
            aria-label="Search people and hashtags"
            autoFocus
          />
          {searchQuery.isFetching && (
            <Loader2 className="text-muted-foreground absolute top-1/2 right-9 size-4 -translate-y-1/2 animate-spin" />
          )}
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
        </form>
      </header>

      {!debouncedQuery ? (
        <div className="px-4 py-6">
          {recentSearches.length > 0 ? (
            <>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Recent searches</h2>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-primary text-xs font-medium hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-1">
                {recentSearches.map((recent) => (
                  <div
                    key={recent}
                    className="hover:bg-muted flex items-center rounded-lg"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(recent)}
                      className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
                    >
                      <Search className="text-muted-foreground size-4 shrink-0" />
                      <span className="truncate text-sm">{recent}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearch(recent)}
                      className="text-muted-foreground hover:text-foreground mr-2 rounded-full p-1"
                      aria-label={`Remove ${recent} from recent searches`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-12 text-center">
              <Search className="text-muted-foreground mx-auto mb-3 size-8" />
              <p className="font-semibold">Find your people</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Search by name, username, or hashtag.
              </p>
            </div>
          )}
        </div>
      ) : searchQuery.isLoading ? (
        <div className="divide-border divide-y" aria-label="Searching">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <div className="bg-muted size-10 animate-pulse rounded-full" />
              <div className="space-y-2">
                <div className="bg-muted h-3 w-32 animate-pulse rounded" />
                <div className="bg-muted h-2.5 w-24 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : searchQuery.isError ? (
        <div className="px-4 py-16 text-center">
          <p className="font-medium">Couldn&apos;t complete search</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {searchQuery.error instanceof Error
              ? searchQuery.error.message
              : "Please try again."}
          </p>
          <button
            type="button"
            onClick={() => void searchQuery.refetch()}
            className="text-primary mt-4 text-sm font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : !hasResults ? (
        <div className="px-4 py-16 text-center">
          <SearchX className="text-muted-foreground mx-auto mb-3 size-8" />
          <p className="font-semibold">
            No results for &ldquo;{debouncedQuery}&rdquo;
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Try another name, username, or hashtag.
          </p>
        </div>
      ) : (
        <div className="pb-8">
          {users.length > 0 && (
            <section>
              <h2 className="text-muted-foreground px-4 pt-4 pb-2 text-xs font-semibold tracking-wide uppercase">
                People
              </h2>
              <div className="divide-border divide-y">
                {users.map((user) => (
                  <UserListItem
                    key={user.id}
                    user={user}
                    onSelect={() => remember(debouncedQuery)}
                    onStateChange={handleStateChange}
                    subtitle={
                      user.bio ? (
                        <span className="line-clamp-1">{user.bio}</span>
                      ) : undefined
                    }
                  />
                ))}
              </div>
            </section>
          )}
          {hashtags.length > 0 && (
            <section>
              <h2 className="text-muted-foreground px-4 pt-5 pb-2 text-xs font-semibold tracking-wide uppercase">
                Hashtags
              </h2>
              <div className="divide-border divide-y">
                {hashtags.map((hashtag) => (
                  <Link
                    key={hashtag.tag}
                    href={`/hashtag/${encodeURIComponent(hashtag.tag)}`}
                    onClick={() => remember(debouncedQuery)}
                    className="hover:bg-muted flex items-center gap-3 px-4 py-3"
                  >
                    <span className="bg-muted flex size-10 items-center justify-center rounded-full">
                      <Hash className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        #{hashtag.tag}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {hashtag.postsCount.toLocaleString()}{" "}
                        {hashtag.postsCount === 1 ? "post" : "posts"}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
