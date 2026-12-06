"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, Heart, Pencil, Pin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { RichText } from "@/src/components/posts/RichText";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/src/lib/api";
import { cn, timeAgo } from "@/src/lib/utils";
import type { CommentDTO } from "@/src/types";

export interface CommentItemProps {
  comment: CommentDTO & { replies?: CommentDTO[] };
  postId: string;
  postAuthorId: string;
  /** Replies are rendered flat — they never nest further. */
  isReply?: boolean;
}

interface RepliesPage {
  items: CommentDTO[];
  nextCursor: string | null;
}

export function CommentItem({
  comment,
  postId,
  postAuthorId,
  isReply = false,
}: CommentItemProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const viewerId = session?.user?.id;

  const [liked, setLiked] = useState(comment.likedByMe);
  const [likesCount, setLikesCount] = useState(comment.likesCount);
  const [pinned, setPinned] = useState(comment.isPinned);
  const [body, setBody] = useState(comment.body);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [replying, setReplying] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [showReplies, setShowReplies] = useState(false);
  const [repliesCount, setRepliesCount] = useState(comment.repliesCount);

  const isAuthor = viewerId === comment.author.id;
  const isPostOwner = viewerId === postAuthorId;

  const repliesQuery = useInfiniteQuery({
    queryKey: ["replies", comment.id],
    queryFn: ({ pageParam }) =>
      apiGet<RepliesPage>(
        `/api/comments/${comment.id}/replies${
          pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""
        }`,
      ),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: showReplies && !isReply,
  });

  const loadedReplies = repliesQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const previewReplies = comment.replies ?? [];
  const repliesToShow = showReplies
    ? loadedReplies.length > 0
      ? loadedReplies
      : previewReplies
    : previewReplies;

  async function toggleLike() {
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => c + (next ? 1 : -1));
    try {
      const res = next
        ? await apiPost<{ likesCount: number; likedByMe: boolean }>(
            `/api/comments/${comment.id}/like`,
          )
        : await apiDelete<{ likesCount: number; likedByMe: boolean }>(
            `/api/comments/${comment.id}/like`,
          );
      setLiked(res.likedByMe);
      setLikesCount(res.likesCount);
    } catch {
      setLiked(!next);
      setLikesCount((c) => c + (next ? -1 : 1));
      toast.error("Couldn't update like");
    }
  }

  async function togglePin() {
    const next = !pinned;
    setPinned(next);
    try {
      if (next) {
        await apiPost(`/api/comments/${comment.id}/pin`);
      } else {
        await apiDelete(`/api/comments/${comment.id}/pin`);
      }
      toast.success(next ? "Comment pinned" : "Comment unpinned");
      queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
    } catch {
      setPinned(!next);
      toast.error("Couldn't update pinned comment");
    }
  }

  const saveEdit = useMutation({
    mutationFn: () =>
      apiPatch<{ comment: CommentDTO }>(`/api/comments/${comment.id}`, {
        body: draft.trim(),
      }),
    onSuccess: (data) => {
      setBody(data.comment.body);
      setEditing(false);
      toast.success("Comment updated");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Failed to update comment"),
  });

  const remove = useMutation({
    mutationFn: () => apiDelete(`/api/comments/${comment.id}`),
    onSuccess: () => {
      toast.success("Comment deleted");
      queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
      if (comment.parentId) {
        queryClient.invalidateQueries({
          queryKey: ["replies", comment.parentId],
        });
      }
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Failed to delete comment"),
  });

  const createReply = useMutation({
    mutationFn: () =>
      apiPost<{ comment: CommentDTO }>(`/api/posts/${postId}/comments`, {
        body: replyBody.trim(),
        parentId: comment.id,
      }),
    onSuccess: () => {
      setReplyBody("");
      setReplying(false);
      setShowReplies(true);
      setRepliesCount((c) => c + 1);
      queryClient.invalidateQueries({ queryKey: ["replies", comment.id] });
      queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Failed to reply"),
  });

  const canSubmitReply = replyBody.trim().length > 0 && !createReply.isPending;

  return (
    <div className={cn("flex gap-2.5", isReply && "pl-1")}>
      <Link
        href={`/profile/${comment.author.username}`}
        aria-label={comment.author.username}
        className="shrink-0 pt-0.5"
      >
        <UserAvatar
          name={comment.author.name}
          username={comment.author.username}
          avatarUrl={comment.author.avatarUrl}
          size={isReply ? "xs" : "sm"}
        />
      </Link>

      <div className="min-w-0 flex-1">
        {pinned && (
          <p className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <Pin className="size-3 fill-current" />
            Pinned
          </p>
        )}

        {editing ? (
          <div className="space-y-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2200}
              rows={2}
              className="resize-none"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  if (draft.trim()) saveEdit.mutate();
                }}
                disabled={!draft.trim() || saveEdit.isPending}
              >
                {saveEdit.isPending ? "Saving…" : "Save"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(body);
                  setEditing(false);
                }}
                disabled={saveEdit.isPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm leading-snug">
            <Link
              href={`/profile/${comment.author.username}`}
              className="mr-1.5 font-semibold hover:underline"
            >
              {comment.author.username}
            </Link>
            <RichText text={body} />
          </p>
        )}

        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span>{timeAgo(comment.createdAt)}</span>

          {likesCount > 0 && (
            <span>
              {likesCount} {likesCount === 1 ? "like" : "likes"}
            </span>
          )}

          {!isReply && (
            <button
              type="button"
              onClick={() => setReplying((v) => !v)}
              className="font-medium hover:text-foreground"
            >
              Reply
            </button>
          )}

          {isAuthor && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraft(body);
                setEditing(true);
              }}
              className="inline-flex items-center gap-0.5 font-medium hover:text-foreground"
            >
              <Pencil className="size-3" />
              Edit
            </button>
          )}

          {(isAuthor || isPostOwner) && (
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className="inline-flex items-center gap-0.5 font-medium hover:text-destructive disabled:opacity-50"
            >
              <Trash2 className="size-3" />
              Delete
            </button>
          )}

          {isPostOwner && !isReply && (
            <button
              type="button"
              onClick={togglePin}
              className="inline-flex items-center gap-0.5 font-medium hover:text-foreground"
            >
              <Pin className="size-3" />
              {pinned ? "Unpin" : "Pin"}
            </button>
          )}
        </div>

        {replying && (
          <div className="mt-2 flex items-start gap-2">
            <CornerDownRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Textarea
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                maxLength={2200}
                rows={1}
                autoFocus
                placeholder={`Reply to @${comment.author.username}…`}
                className="min-h-[38px] resize-none"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setReplying(false);
                    setReplyBody("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (canSubmitReply) createReply.mutate();
                  }}
                  disabled={!canSubmitReply}
                >
                  {createReply.isPending ? "Replying…" : "Reply"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {!isReply && (repliesToShow.length > 0 || repliesCount > 0) && (
          <div className="mt-2 space-y-3">
            {repliesToShow.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                postId={postId}
                postAuthorId={postAuthorId}
                isReply
              />
            ))}

            <div className="flex flex-wrap items-center gap-3 pl-1">
              {!showReplies && repliesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowReplies(true)}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  View all {repliesCount}{" "}
                  {repliesCount === 1 ? "reply" : "replies"}
                </button>
              )}

              {showReplies && repliesQuery.hasNextPage && (
                <button
                  type="button"
                  onClick={() => repliesQuery.fetchNextPage()}
                  disabled={repliesQuery.isFetchingNextPage}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                >
                  {repliesQuery.isFetchingNextPage
                    ? "Loading…"
                    : "Show more replies"}
                </button>
              )}

              {showReplies && (
                <button
                  type="button"
                  onClick={() => setShowReplies(false)}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Hide replies
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={toggleLike}
        aria-label={liked ? "Unlike comment" : "Like comment"}
        className="mt-1 shrink-0 self-start p-1"
      >
        <Heart
          className={cn(
            "size-3.5 transition-colors",
            liked ? "fill-destructive text-destructive" : "text-muted-foreground",
          )}
        />
      </button>
    </div>
  );
}
