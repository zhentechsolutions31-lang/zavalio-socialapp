"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { CommentItem } from "@/src/components/posts/CommentItem";
import { apiGet, apiPost } from "@/src/lib/api";
import { cn } from "@/src/lib/utils";
import type { CommentDTO } from "@/src/types";

export interface CommentSectionProps {
  postId: string;
  /** Author of the post — may pin/unpin and delete any comment. */
  postOwnerId: string;
  className?: string;
}

type CommentWithReplies = CommentDTO & { replies: CommentDTO[] };

interface CommentsPage {
  items: CommentWithReplies[];
  nextCursor: string | null;
}

export function CommentSection({
  postId,
  postOwnerId,
  className,
}: CommentSectionProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);

  const query = useInfiniteQuery({
    queryKey: ["post-comments", postId],
    queryFn: ({ pageParam }) =>
      apiGet<CommentsPage>(
        `/api/posts/${postId}/comments${
          pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""
        }`,
      ),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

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

  const create = useMutation({
    mutationFn: () =>
      apiPost<{ comment: CommentDTO }>(`/api/posts/${postId}/comments`, {
        body: body.trim(),
      }),
    onSuccess: () => {
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
      void queryClient.invalidateQueries({ queryKey: ["post", postId] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Failed to comment"),
  });

  const comments = query.data?.pages.flatMap((p) => p.items) ?? [];
  const canSubmit = body.trim().length > 0 && !create.isPending;

  return (
    <section className={cn("space-y-4 p-4", className)} aria-label="Comments">
      <h2 className="text-sm font-semibold">Comments</h2>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) create.mutate();
        }}
        className="flex items-start gap-2.5"
      >
        <UserAvatar
          name={session?.user?.name ?? "?"}
          username={session?.user?.username}
          avatarUrl={session?.user?.avatarUrl}
          size="sm"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2200}
            rows={1}
            placeholder="Add a comment…"
            className="min-h-[38px] resize-none"
          />
          {body.trim().length > 0 && (
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!canSubmit}>
                {create.isPending ? "Posting…" : "Post"}
              </Button>
            </div>
          )}
        </div>
      </form>

      {/* List */}
      {query.isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="py-6 text-center">
          <p className="text-muted-foreground text-sm">
            Couldn&apos;t load comments.
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-primary mt-2 text-sm font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : comments.length === 0 ? (
        <div className="py-8 text-center">
          <p className="font-medium">No comments yet</p>
          <p className="text-muted-foreground text-sm">
            Start the conversation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              postId={postId}
              postAuthorId={postOwnerId}
            />
          ))}

          {hasNextPage && (
            <div ref={sentinelRef} className="flex justify-center pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? "Loading…" : "Load more comments"}
              </Button>
            </div>
          )}
        </div>
      )}

      <p className="text-muted-foreground pt-1 text-center text-xs">
        <Link href={`/post/${postId}`} className="hover:text-foreground">
          View post
        </Link>
      </p>
    </section>
  );
}
