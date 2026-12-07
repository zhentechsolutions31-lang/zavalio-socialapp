"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { PostCard } from "@/src/components/posts/PostCard";
import { PostComposer } from "@/src/components/posts/PostComposer";
import { PostGrid } from "@/src/components/posts/PostGrid";
import { buttonVariants } from "@/src/components/ui/button";
import { apiGet } from "@/src/lib/api";
import { cn } from "@/src/lib/utils";
import type { PaginatedResponse, PostDTO } from "@/src/types";

interface PostCollectionProps {
  queryKey: readonly unknown[];
  endpoint: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyCta?: { label: string; href: string };
  layout?: "list" | "grid";
  showComposer?: boolean;
  removeOnUnsaved?: boolean;
  title?: string;
  titlePrefix?: string;
  className?: string;
}

type CollectionPage = PaginatedResponse<PostDTO> & { postsCount?: number };

function pageUrl(endpoint: string, cursor: string | null) {
  const separator = endpoint.includes("?") ? "&" : "?";
  return `${endpoint}${separator}limit=12${
    cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
  }`;
}

export function PostCollection({
  queryKey,
  endpoint,
  emptyTitle,
  emptyDescription,
  emptyCta,
  layout = "list",
  showComposer = false,
  removeOnUnsaved = false,
  title,
  titlePrefix = "#",
  className,
}: PostCollectionProps) {
  const queryClient = useQueryClient();
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<CollectionPage>(pageUrl(endpoint, pageParam as string | null)),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const posts = useMemo(() => {
    const seen = new Set<string>();
    return (
      query.data?.pages.flatMap((page) =>
        page.items.filter((post) => {
          if (seen.has(post.id)) return false;
          seen.add(post.id);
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
      { rootMargin: "400px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  function handleCreated(post: PostDTO) {
    queryClient.setQueryData<InfiniteData<CollectionPage>>(
      queryKey,
      (current) => {
        if (!current) {
          return {
            pages: [{ items: [post], nextCursor: null }],
            pageParams: [null],
          };
        }
        return {
          ...current,
          pages: [
            {
              ...current.pages[0],
              items: [post, ...current.pages[0].items],
            },
            ...current.pages.slice(1),
          ],
        };
      },
    );
  }

  function handleDeleted(id: string) {
    queryClient.setQueryData<InfiniteData<CollectionPage>>(
      queryKey,
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                items: page.items.filter((post) => post.id !== id),
              })),
            }
          : current,
    );
    // A removed row may have been the cursor for the next page. Refetch the
    // loaded pages so pagination resumes from a cursor that still exists.
    void queryClient.invalidateQueries({ queryKey });
  }

  // Drops an optimistic post without refetching (used when the real post
  // replaces it on success, or the publish fails).
  function handleOptimisticRemoved(id: string) {
    queryClient.setQueryData<InfiniteData<CollectionPage>>(
      queryKey,
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                items: page.items.filter((post) => post.id !== id),
              })),
            }
          : current,
    );
  }

  function handleUpdated(updated: PostDTO) {
    queryClient.setQueryData<InfiniteData<CollectionPage>>(
      queryKey,
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                items: page.items.map((post) =>
                  post.id === updated.id ? updated : post,
                ),
              })),
            }
          : current,
    );
  }

  return (
    <div className={cn("mx-auto w-full", className)}>
      {title && (
        <header className="border-border border-b px-4 py-5">
          <h1 className="text-xl font-semibold">
            {titlePrefix}
            {title}
          </h1>
          {typeof query.data?.pages[0]?.postsCount === "number" && (
            <p className="text-muted-foreground mt-1 text-sm">
              {query.data.pages[0].postsCount.toLocaleString()}{" "}
              {query.data.pages[0].postsCount === 1 ? "post" : "posts"}
            </p>
          )}
        </header>
      )}

      {showComposer && (
        <div className="border-border bg-card border-b px-3 py-4 sm:rounded-2xl sm:border sm:p-4">
          <PostComposer
            onCreated={handleCreated}
            onOptimisticCreated={handleCreated}
            onOptimisticRemoved={handleOptimisticRemoved}
          />
        </div>
      )}

      {query.isLoading ? (
        <PostCollectionSkeleton layout={layout} />
      ) : query.isError ? (
        <div className="px-4 py-16 text-center">
          <p className="font-medium">Couldn&apos;t load posts</p>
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
      ) : posts.length === 0 ? (
        <div className="px-4 py-16 text-center">
          <div className="bg-muted mx-auto mb-4 flex size-14 items-center justify-center rounded-full text-2xl">
            {layout === "grid" ? "Explore" : "Share"}
          </div>
          <p className="font-semibold">{emptyTitle}</p>
          <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
            {emptyDescription}
          </p>
          {emptyCta && (
            <Link
              href={emptyCta.href}
              className={cn(buttonVariants({ variant: "default" }), "mt-4")}
            >
              {emptyCta.label}
            </Link>
          )}
        </div>
      ) : layout === "grid" ? (
        <PostGrid posts={posts} />
      ) : (
        <div>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onDeleted={handleDeleted}
              onUpdated={handleUpdated}
              onUnsaved={removeOnUnsaved ? handleDeleted : undefined}
              className="sm:rounded-2xl sm:border"
            />
          ))}
        </div>
      )}

      <div ref={loadMoreRef} className="h-16" aria-hidden />
      {isFetchingNextPage && (
        <div className="text-muted-foreground flex justify-center pb-8">
          <Loader2
            className="size-5 animate-spin"
            aria-label="Loading more posts"
          />
        </div>
      )}
      {!hasNextPage && posts.length > 0 && (
        <p className="text-muted-foreground pb-10 text-center text-xs">
          You&apos;re all caught up
        </p>
      )}
    </div>
  );
}

function PostCollectionSkeleton({ layout }: { layout: "list" | "grid" }) {
  if (layout === "grid") {
    return (
      <div
        className="grid grid-cols-3 gap-0.5 sm:gap-1"
        aria-label="Loading posts"
      >
        {Array.from({ length: 9 }, (_, index) => (
          <div key={index} className="bg-muted aspect-square animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-label="Loading posts">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="border-border bg-card border-y p-4 sm:rounded-2xl sm:border"
        >
          <div className="flex items-center gap-3">
            <div className="bg-muted size-10 animate-pulse rounded-full" />
            <div className="space-y-2">
              <div className="bg-muted h-3 w-32 animate-pulse rounded" />
              <div className="bg-muted h-2.5 w-24 animate-pulse rounded" />
            </div>
          </div>
          <div className="bg-muted mt-4 aspect-[4/5] animate-pulse rounded-lg" />
        </div>
      ))}
    </div>
  );
}
