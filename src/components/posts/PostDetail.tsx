"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import { PostCard } from "@/src/components/posts/PostCard";
import { CommentSection } from "@/src/components/posts/CommentSection";
import { apiGet } from "@/src/lib/api";
import type { PostDTO } from "@/src/types";

interface PostDetailProps {
  postId: string;
}

function isPostNotFound(error: unknown) {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message === "post not found" || message === "post not available";
}

function DetailHeader() {
  return (
    <header className="border-border bg-background/90 flex h-12 items-center gap-3 border-b px-3 backdrop-blur-sm">
      <Link
        href="/feed"
        aria-label="Back to feed"
        className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-1 text-sm font-medium"
      >
        <ArrowLeft className="size-5" />
        <span>Back</span>
      </Link>
      <h1 className="text-base font-semibold">Post</h1>
    </header>
  );
}

export function PostDetail({ postId }: PostDetailProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const postQuery = useQuery({
    queryKey: ["post", postId],
    queryFn: () => apiGet<{ post: PostDTO }>(`/api/posts/${postId}`),
    retry: (failureCount, error) => !isPostNotFound(error) && failureCount < 1,
  });

  if (postQuery.isLoading) {
    return (
      <div className="border-border bg-card mx-auto min-h-screen w-full max-w-[630px] lg:border-x">
        <DetailHeader />
        <div role="status" aria-label="Loading post">
          <span className="sr-only">Loading post</span>
          <div className="border-border flex items-center gap-3 border-b p-3">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <Skeleton className="aspect-square w-full rounded-none" />
          <div className="space-y-3 p-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      </div>
    );
  }

  if (postQuery.isError && isPostNotFound(postQuery.error)) {
    return (
      <div className="border-border bg-card mx-auto min-h-screen w-full max-w-[630px] lg:border-x">
        <DetailHeader />
        <div className="flex flex-col items-center px-6 py-20 text-center">
          <h2 className="text-lg font-semibold">Post not found</h2>
          <p className="text-muted-foreground mt-1 max-w-sm text-sm">
            This post may have been removed or is not available to you.
          </p>
          <Link
            href="/feed"
            className="bg-primary text-primary-foreground hover:bg-primary/80 mt-5 inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium"
          >
            Back to feed
          </Link>
        </div>
      </div>
    );
  }

  if (postQuery.isError || !postQuery.data) {
    return (
      <div className="border-border bg-card mx-auto min-h-screen w-full max-w-[630px] lg:border-x">
        <DetailHeader />
        <div
          role="alert"
          className="flex flex-col items-center px-6 py-20 text-center"
        >
          <AlertCircle className="text-muted-foreground size-8" />
          <h2 className="mt-3 text-lg font-semibold">
            Couldn&apos;t load this post
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Check your connection and try again.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-5"
            onClick={() => void postQuery.refetch()}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const post = postQuery.data.post;

  return (
    <div className="border-border bg-card mx-auto min-h-screen w-full max-w-[630px] lg:border-x">
      <DetailHeader />
      <PostCard
        post={post}
        showCommentsPreview={false}
        onUpdated={(updatedPost) =>
          queryClient.setQueryData<{ post: PostDTO }>(["post", postId], {
            post: updatedPost,
          })
        }
        onDeleted={() => {
          queryClient.removeQueries({ queryKey: ["post", postId] });
          queryClient.removeQueries({ queryKey: ["post-comments", postId] });
          router.replace("/feed");
        }}
      />
      <CommentSection postId={post.id} postOwnerId={post.author.id} />
    </div>
  );
}
