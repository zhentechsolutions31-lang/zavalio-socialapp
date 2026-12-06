"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { RichText } from "@/src/components/posts/RichText";
import { apiGet, apiPost } from "@/src/lib/api";
import { cn, timeAgo } from "@/src/lib/utils";
import type { CommentDTO } from "@/src/types";

interface PostCommentsPreviewProps {
  postId: string;
  commentsCount: number;
  onCountChange: (count: number) => void;
}

export function PostCommentsPreview({
  postId,
  commentsCount,
  onCountChange,
}: PostCommentsPreviewProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");

  const preview = useQuery({
    queryKey: ["post-comments", postId, "preview"],
    queryFn: () =>
      apiGet<{ items: CommentDTO[] }>(`/api/posts/${postId}/comments?limit=2`),
    enabled: commentsCount > 0,
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (text: string) =>
      apiPost<{ comment: CommentDTO }>(`/api/posts/${postId}/comments`, {
        body: text,
      }),
    onSuccess: () => {
      setBody("");
      onCountChange(commentsCount + 1);
      void queryClient.invalidateQueries({
        queryKey: ["post-comments", postId],
      });
      void queryClient.invalidateQueries({ queryKey: ["post", postId] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-posts"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't add comment"),
  });

  return (
    <div className="px-3 pb-3">
      {preview.data?.items.length ? (
        <div className="space-y-1.5 pt-1">
          {preview.data.items.map((comment) => (
            <div key={comment.id} className="text-sm leading-snug">
              <Link
                href={`/profile/${comment.author.username}`}
                className="mr-1.5 font-semibold hover:underline"
              >
                {comment.author.username}
              </Link>
              <RichText text={comment.body} className="inline" />
              <span className="ml-1.5 text-xs text-muted-foreground">
                {timeAgo(comment.createdAt)}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = body.trim();
          if (text && !mutation.isPending) mutation.mutate(text);
        }}
      >
        <UserAvatar
          name={session?.user?.name ?? "?"}
          username={session?.user?.username}
          avatarUrl={session?.user?.avatarUrl}
          size="xs"
          className="hidden sm:flex"
        />
        <Input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Add a comment…"
          maxLength={2200}
          className="h-9 flex-1 rounded-full bg-muted/60"
          aria-label="Add a comment"
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon-sm"
          disabled={!body.trim() || mutation.isPending}
          aria-label="Post comment"
        >
          <Send className={cn("size-4", mutation.isPending && "animate-pulse")} />
        </Button>
      </form>
    </div>
  );
}
