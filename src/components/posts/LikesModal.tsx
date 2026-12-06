"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Skeleton } from "@/src/components/ui/skeleton";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiGet } from "@/src/lib/api";
import type { UserDTO } from "@/src/types";

interface LikesModalProps {
  postId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

interface LikesPage {
  items: UserDTO[];
  nextCursor: string | null;
}

export function LikesModal({ postId, open, onOpenChange }: LikesModalProps) {
  const query = useInfiniteQuery({
    queryKey: ["post-likes", postId],
    queryFn: ({ pageParam }) => {
      const cursor = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : "";
      return apiGet<LikesPage>(`/api/posts/${postId}/likes${cursor}`);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: open,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const users = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Likes</DialogTitle>
        </DialogHeader>

        <div className="scrollbar-none max-h-[60vh] overflow-y-auto">
          {query.isLoading ? (
            <div className="flex flex-col gap-3 py-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              ))}
            </div>
          ) : query.isError ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Couldn&apos;t load likes.
            </p>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No likes yet.
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {users.map((u) => (
                <Link
                  key={u.id}
                  href={`/profile/${u.username}`}
                  onClick={() => onOpenChange(false)}
                  className="flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-muted"
                >
                  <UserAvatar
                    name={u.name}
                    username={u.username}
                    avatarUrl={u.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{u.username}
                    </p>
                  </div>
                </Link>
              ))}

              {hasNextPage && (
                <div ref={sentinelRef} className="flex justify-center py-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                  >
                    {isFetchingNextPage ? "Loading…" : "Load more"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
