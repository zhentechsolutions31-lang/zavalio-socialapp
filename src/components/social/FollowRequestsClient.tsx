"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, UserPlus } from "lucide-react";
import { FollowRequestItem } from "@/src/components/social/FollowRequestItem";
import { apiGet } from "@/src/lib/api";
import type { FollowRequestDTO } from "@/src/types";

type RequestsPage = {
  requests: FollowRequestDTO[];
  nextCursor: string | null;
};

export function FollowRequestsClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const queryKey = ["follow-requests", "all"] as const;
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<RequestsPage>(
        `/api/users/me/follow-requests?limit=20${
          pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""
        }`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const requests = useMemo(() => {
    const seen = new Set<string>();
    return (
      query.data?.pages.flatMap((page) =>
        page.requests.filter((request) => {
          if (seen.has(request.requestId)) return false;
          seen.add(request.requestId);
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

  function handleResponded(requestId: string) {
    queryClient.setQueryData<InfiniteData<RequestsPage>>(queryKey, (current) =>
      current
        ? {
            ...current,
            pages: current.pages.map((page) => ({
              ...page,
              requests: page.requests.filter(
                (request) => request.requestId !== requestId,
              ),
            })),
          }
        : current,
    );
    void queryClient.invalidateQueries({ queryKey: ["follow-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    router.refresh();
  }

  return (
    <div className="border-border mx-auto min-h-screen w-full max-w-[630px] border-x">
      <header className="bg-background/95 border-border sticky top-0 z-10 border-b px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href="/notifications"
            className="hover:bg-muted rounded-full p-1"
            aria-label="Back to notifications"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold">Follow requests</h1>
            <p className="text-muted-foreground text-xs">
              People asking to follow your private account
            </p>
          </div>
        </div>
      </header>

      {query.isLoading ? (
        <div
          className="divide-border divide-y"
          aria-label="Loading follow requests"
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
          <p className="font-medium">Couldn&apos;t load follow requests</p>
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
      ) : requests.length === 0 ? (
        <div className="px-4 py-16 text-center">
          <UserPlus className="text-muted-foreground mx-auto mb-3 size-8" />
          <p className="font-semibold">No pending requests</p>
          <p className="text-muted-foreground mt-1 text-sm">
            New requests to follow your private account will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-border divide-y">
          {requests.map((request) => (
            <FollowRequestItem
              key={request.requestId}
              request={request}
              onResponded={handleResponded}
            />
          ))}
        </div>
      )}

      <div ref={loadMoreRef} className="h-12" aria-hidden />
      {isFetchingNextPage && (
        <div className="text-muted-foreground flex justify-center pb-6">
          <Loader2
            className="size-5 animate-spin"
            aria-label="Loading more requests"
          />
        </div>
      )}
    </div>
  );
}
