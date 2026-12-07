"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Bookmark, Heart, MapPin, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { LikesModal } from "@/src/components/posts/LikesModal";
import { PostMedia } from "@/src/components/posts/PostMedia";
import { PostMenu } from "@/src/components/posts/PostMenu";
import { PostCommentsPreview } from "@/src/components/posts/PostCommentsPreview";
import { RichText } from "@/src/components/posts/RichText";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/src/lib/api";
import { useUIStore } from "@/src/store/useUIStore";
import { CAPTION_MAX } from "@/src/lib/constants";
import { cn, timeAgo } from "@/src/lib/utils";
import type { PostDTO, UserDTO } from "@/src/types";

interface PostCardProps {
  post: PostDTO;
  onDeleted?: (id: string) => void;
  onUpdated?: (post: PostDTO) => void;
  onUnsaved?: (id: string) => void;
  showCommentsPreview?: boolean;
  className?: string;
}

const CAPTION_CLAMP_LENGTH = 140;

export function PostCard({
  post,
  onDeleted,
  onUpdated,
  onUnsaved,
  showCommentsPreview = true,
  className,
}: PostCardProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const setSharePost = useUIStore((state) => state.setSharePost);
  const isOwner = session?.user?.id === post.author.id;

  const [liked, setLiked] = useState(post.likedByMe);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);
  const [saved, setSaved] = useState(post.savedByMe);
  const [caption, setCaption] = useState(post.caption);
  const [location, setLocation] = useState(post.location);
  const [expanded, setExpanded] = useState(false);
  const [likesOpen, setLikesOpen] = useState(false);

  // First liker for the "Liked by @x and N others" summary. Fetched lazily
  // (limit=1) only when the post has likes; shares nothing with the modal's
  // paginated ["post-likes", id] query.
  const firstLikerQuery = useQuery({
    queryKey: ["post-first-liker", post.id],
    queryFn: () =>
      apiGet<{ items: UserDTO[]; nextCursor: string | null }>(
        `/api/posts/${post.id}/likes?limit=1`,
      ),
    enabled: likesCount > 0,
    staleTime: 60_000,
  });
  const firstLiker = firstLikerQuery.data?.items[0] ?? null;

  const [isEditing, setIsEditing] = useState(false);
  const [draftCaption, setDraftCaption] = useState(post.caption ?? "");
  const [draftLocation, setDraftLocation] = useState(post.location ?? "");
  const [savingEdit, setSavingEdit] = useState(false);

  const [previousPost, setPreviousPost] = useState(post);
  if (
    previousPost.id !== post.id ||
    previousPost.likedByMe !== post.likedByMe ||
    previousPost.likesCount !== post.likesCount ||
    previousPost.commentsCount !== post.commentsCount ||
    previousPost.savedByMe !== post.savedByMe ||
    previousPost.caption !== post.caption ||
    previousPost.location !== post.location
  ) {
    const previous = previousPost;
    setPreviousPost(post);
    if (previous.id !== post.id || previous.likedByMe !== post.likedByMe) {
      setLiked(post.likedByMe);
    }
    if (previous.id !== post.id || previous.likesCount !== post.likesCount) {
      setLikesCount(post.likesCount);
    }
    if (
      previous.id !== post.id ||
      previous.commentsCount !== post.commentsCount
    ) {
      setCommentsCount(post.commentsCount);
    }
    if (previous.id !== post.id || previous.savedByMe !== post.savedByMe) {
      setSaved(post.savedByMe);
    }
    if (previous.id !== post.id || previous.caption !== post.caption) {
      setCaption(post.caption);
    }
    if (previous.id !== post.id || previous.location !== post.location) {
      setLocation(post.location);
    }
  }

  async function toggleLike() {
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => c + (next ? 1 : -1));
    try {
      const res = next
        ? await apiPost<{ likesCount: number; likedByMe: boolean }>(
            `/api/posts/${post.id}/like`,
          )
        : await apiDelete<{ likesCount: number; likedByMe: boolean }>(
            `/api/posts/${post.id}/like`,
          );
      setLiked(res.likedByMe);
      setLikesCount(res.likesCount);
      void queryClient.invalidateQueries({ queryKey: ["liked"] });
      void queryClient.invalidateQueries({
        queryKey: ["post-likes", post.id],
      });
      void queryClient.invalidateQueries({
        queryKey: ["post-first-liker", post.id],
      });
    } catch {
      setLiked(!next);
      setLikesCount((c) => c + (next ? -1 : 1));
      toast.error("Couldn't update like");
    }
  }

  function handleDoubleTapLike() {
    if (!liked) void toggleLike();
  }

  async function toggleSave() {
    const next = !saved;
    setSaved(next);
    try {
      const res = next
        ? await apiPost<{ savedByMe: boolean }>(`/api/posts/${post.id}/save`)
        : await apiDelete<{ savedByMe: boolean }>(`/api/posts/${post.id}/save`);
      setSaved(res.savedByMe);
      void queryClient.invalidateQueries({ queryKey: ["saved"] });
      if (!res.savedByMe) onUnsaved?.(post.id);
    } catch {
      setSaved(!next);
      toast.error("Couldn't update saved post");
    }
  }

  function startEdit() {
    setDraftCaption(caption ?? "");
    setDraftLocation(location ?? "");
    setIsEditing(true);
  }

  async function saveEdit() {
    setSavingEdit(true);
    try {
      const res = await apiPatch<{ post: PostDTO }>(`/api/posts/${post.id}`, {
        caption: draftCaption.trim(),
        location: draftLocation.trim() || null,
      });
      setCaption(res.post.caption);
      setLocation(res.post.location);
      onUpdated?.(res.post);
      setIsEditing(false);
      toast.success("Post updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update post");
    } finally {
      setSavingEdit(false);
    }
  }

  function invalidatePostAndSocialQueries() {
    for (const queryKey of [
      ["feed"],
      ["explore"],
      ["profile-posts"],
      ["saved"],
      ["liked"],
      ["hashtag"],
      ["post", post.id],
      ["connections"],
      ["suggestions"],
      ["user-search"],
      ["follow-requests"],
      ["notifications"],
      ["blocked-users"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }

  function handleDeleted() {
    invalidatePostAndSocialQueries();
    onDeleted?.(post.id);
  }

  function handleAuthorMuted() {
    invalidatePostAndSocialQueries();
    onDeleted?.(post.id);
  }

  function handleAuthorBlocked() {
    invalidatePostAndSocialQueries();
    onDeleted?.(post.id);
  }

  const isLong = (caption?.length ?? 0) > CAPTION_CLAMP_LENGTH;

  return (
    <article className={cn("border-border bg-card border-b", className)}>
      {/* Header */}
      <div className="flex items-center gap-3 px-3 py-3">
        <Link
          href={`/profile/${post.author.username}`}
          aria-label={post.author.username}
        >
          <UserAvatar
            name={post.author.name}
            username={post.author.username}
            avatarUrl={post.author.avatarUrl}
            size="sm"
          />
        </Link>

        <div className="min-w-0 flex-1 leading-tight">
          <Link
            href={`/profile/${post.author.username}`}
            className="block truncate text-sm font-semibold hover:underline"
          >
            {post.author.name}
          </Link>
          <div className="text-muted-foreground flex items-center gap-1 text-xs">
            <span className="truncate">@{post.author.username}</span>
            <span aria-hidden>·</span>
            <span className="shrink-0">{timeAgo(post.createdAt)}</span>
            {location && (
              <>
                <span aria-hidden>·</span>
                <MapPin className="size-3 shrink-0" />
                <span className="truncate">{location}</span>
              </>
            )}
          </div>
        </div>

        <PostMenu
          post={post}
          isOwner={isOwner}
          saved={saved}
          onSaveToggle={toggleSave}
          onDeleted={handleDeleted}
          onUpdated={onUpdated}
          onEditToggle={startEdit}
          onAuthorMuted={handleAuthorMuted}
          onAuthorBlocked={handleAuthorBlocked}
        />
      </div>

      {/* Media */}
      {post.media.length > 0 && (
        <PostMedia media={post.media} onDoubleTapLike={handleDoubleTapLike} />
      )}

      {/* Actions */}
      <div className="flex items-center gap-0.5 px-1.5 pt-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={liked ? "Unlike" : "Like"}
          onClick={toggleLike}
          className="size-9"
        >
          <Heart
            className={cn(
              "size-6 transition-colors",
              liked && "fill-destructive text-destructive",
            )}
          />
        </Button>

        <Link
          href={`/post/${post.id}`}
          aria-label="Comment"
          className="hover:bg-muted inline-flex size-9 items-center justify-center rounded-lg"
        >
          <MessageCircle className="size-6" />
        </Link>

        <Button
          variant="ghost"
          size="icon"
          aria-label="Share"
          onClick={() =>
            setSharePost({
              id: post.id,
              caption: post.caption,
              thumbnailUrl: post.media[0]?.url ?? null,
              author: {
                id: post.author.id,
                name: post.author.name,
                username: post.author.username,
                avatarUrl: post.author.avatarUrl,
              },
            })
          }
          className="size-9"
        >
          <Send className="size-6" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          aria-label={saved ? "Unsave" : "Save"}
          onClick={toggleSave}
          className="ml-auto size-9"
        >
          <Bookmark
            className={cn("size-6 transition-colors", saved && "fill-current")}
          />
        </Button>
      </div>

      {/* Likes summary */}
      {likesCount > 0 && (
        <button
          type="button"
          onClick={() => setLikesOpen(true)}
          className="text-muted-foreground hover:text-foreground block px-3 pt-1 text-sm"
        >
          {firstLiker ? (
            <>
              Liked by{" "}
              <span className="text-foreground font-semibold">
                {firstLiker.id === session?.user?.id
                  ? "you"
                  : `@${firstLiker.username}`}
              </span>
              {likesCount > 1 && (
                <>
                  {" "}
                  and{" "}
                  <span className="text-foreground font-semibold">
                    {likesCount - 1}
                  </span>{" "}
                  {likesCount - 1 === 1 ? "other" : "others"}
                </>
              )}
            </>
          ) : (
            <>
              <span className="text-foreground font-semibold">
                {likesCount}
              </span>{" "}
              {likesCount === 1 ? "like" : "likes"}
            </>
          )}
        </button>
      )}

      {/* Caption / inline edit */}
      {isEditing ? (
        <div className="space-y-2 px-3 pt-1">
          <Textarea
            value={draftCaption}
            onChange={(e) => setDraftCaption(e.target.value)}
            maxLength={CAPTION_MAX}
            rows={3}
            className="resize-none"
            placeholder="Edit caption"
          />
          <Input
            value={draftLocation}
            onChange={(e) => setDraftLocation(e.target.value)}
            maxLength={100}
            placeholder="Location (optional)"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={saveEdit} disabled={savingEdit}>
              {savingEdit ? "Saving…" : "Save"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIsEditing(false)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        caption && (
          <div className="px-3 pt-1 text-sm leading-snug">
            <Link
              href={`/profile/${post.author.username}`}
              className="mr-1.5 font-semibold hover:underline"
            >
              {post.author.username}
            </Link>
            <RichText
              text={caption}
              className={cn(!expanded && isLong && "line-clamp-2")}
            />
            {isLong && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-muted-foreground hover:text-foreground ml-1 text-xs"
              >
                {expanded ? "less" : "more"}
              </button>
            )}
          </div>
        )
      )}

      {/* Comments link */}
      {commentsCount > 0 && (
        <Link
          href={`/post/${post.id}`}
          className="text-muted-foreground hover:text-foreground block px-3 pt-1 text-sm"
        >
          View all {commentsCount}{" "}
          {commentsCount === 1 ? "comment" : "comments"}
        </Link>
      )}

      {showCommentsPreview && (
        <PostCommentsPreview
          postId={post.id}
          commentsCount={commentsCount}
          onCountChange={setCommentsCount}
        />
      )}

      <LikesModal
        postId={post.id}
        open={likesOpen}
        onOpenChange={setLikesOpen}
      />
    </article>
  );
}
