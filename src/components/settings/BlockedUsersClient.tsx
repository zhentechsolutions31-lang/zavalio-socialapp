"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { UserListItem } from "@/src/components/social/UserListItem";
import { Button } from "@/src/components/ui/button";
import { apiDelete, apiGet } from "@/src/lib/api";
import type { UserDTO } from "@/src/types";

type BlockedPage = { blocked: UserDTO[]; nextCursor: string | null };

export function BlockedUsersClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const queryKey = ["blocked-users"] as const;
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<BlockedPage>(
        `/api/users/me/blocked?limit=20${
          pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""
        }`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const users = useMemo(() => {
    const seen = new Set<string>();
    return (
      query.data?.pages.flatMap((page) =>
        page.blocked.filter((user) => {
          if (seen.has(user.id)) return false;
          seen.add(user.id);
          return true;
        }),
      ) ?? []
    );
  }, [query.data]);

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = query;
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

  async function unblock(user: UserDTO) {
    try {
      await apiDelete<{ blocked: boolean }>(`/api/users/${user.id}/block`);
      toast.success(`Unblocked @${user.username}`);
      queryClient.setQueryData<InfiniteData<BlockedPage>>(
        queryKey,
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  blocked: page.blocked.filter((item) => item.id !== user.id),
                })),
              }
            : current,
      );
      for (const key of [
        ["suggestions"],
        ["user-search"],
        ["connections"],
        ["feed"],
        ["notifications"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't unblock user",
      );
    }
  }

  return (
    <div className="border-border mx-auto min-h-screen w-full max-w-[630px] border-x">
      <header className="bg-background/95 border-border sticky top-0 z-10 border-b px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href="/settings"
            className="hover:bg-muted rounded-full p-1"
            aria-label="Back to settings"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold">Blocked users</h1>
            <p className="text-muted-foreground text-xs">
              Unblocking does not restore follows.
            </p>
          </div>
        </div>
      </header>

      {query.isLoading ? (
        <div
          className="divide-border divide-y"
          aria-label="Loading blocked users"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <div className="bg-muted size-10 animate-pulse rounded-full" />
              <div className="bg-muted h-3 w-32 animate-pulse rounded" />
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="px-4 py-16 text-center">
          <p className="font-medium">Couldn&apos;t load blocked users</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {query.error instanceof Error
              ? query.error.message
              : "Please try again."}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-primary mt-4 text-sm font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : users.length === 0 ? (
        <div className="px-4 py-16 text-center">
          <Ban className="text-muted-foreground mx-auto mb-3 size-8" />
          <p className="font-semibold">No blocked users</p>
          <p className="text-muted-foreground mt-1 text-sm">
            People you block will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-border divide-y">
          {users.map((user) => (
            <UserListItem
              key={user.id}
              user={user}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void unblock(user)}
                >
                  Unblock
                </Button>
              }
            />
          ))}
        </div>
      )}

      <div ref={loadMoreRef} className="h-12" aria-hidden />
      {isFetchingNextPage && (
        <div className="text-muted-foreground flex justify-center pb-6">
          <Loader2
            className="size-5 animate-spin"
            aria-label="Loading more blocked users"
          />
        </div>
      )}
    </div>
  );
}
