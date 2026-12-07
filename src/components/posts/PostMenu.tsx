"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Bookmark,
  Flag,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { ReportDialog } from "@/src/components/posts/ReportDialog";
import { apiDelete, apiPost } from "@/src/lib/api";
import type { PostDTO } from "@/src/types";

interface PostMenuProps {
  post: PostDTO;
  isOwner: boolean;
  /** Current saved state, owned by the parent (PostCard). */
  saved?: boolean;
  /** Toggles save via the parent's save endpoint handler. */
  onSaveToggle?: () => void;
  onDeleted?: (id: string) => void;
  onUpdated?: (post: PostDTO) => void;
  onEditToggle?: () => void;
  onAuthorMuted?: () => void;
  onAuthorBlocked?: () => void;
}

export function PostMenu({
  post,
  isOwner,
  saved = post.savedByMe,
  onSaveToggle,
  onDeleted,
  onEditToggle,
  onAuthorMuted,
  onAuthorBlocked,
}: PostMenuProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [muted, setMuted] = useState(post.author.isMutedByMe ?? false);
  const [safetyPending, setSafetyPending] = useState<"mute" | "block" | null>(
    null,
  );
  const router = useRouter();
  const [previousAuthorId, setPreviousAuthorId] = useState(post.author.id);

  if (previousAuthorId !== post.author.id) {
    setPreviousAuthorId(post.author.id);
    setMuted(post.author.isMutedByMe ?? false);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/post/${post.id}`,
      );
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy link");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this post? This can't be undone.")) return;
    setDeleting(true);
    try {
      await apiDelete<{ ok: boolean }>(`/api/posts/${post.id}`);
      toast.success("Post deleted");
      onDeleted?.(post.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete post");
    } finally {
      setDeleting(false);
    }
  }

  async function toggleMute() {
    if (safetyPending) return;
    const previous = muted;
    setMuted(!previous);
    setSafetyPending("mute");
    try {
      const result = previous
        ? await apiDelete<{ muted: boolean }>(
            `/api/users/${post.author.id}/mute`,
          )
        : await apiPost<{ muted: boolean }>(
            `/api/users/${post.author.id}/mute`,
          );
      setMuted(result.muted);
      toast.success(
        result.muted
          ? `Muted @${post.author.username}`
          : `Unmuted @${post.author.username}`,
      );
      if (result.muted) onAuthorMuted?.();
    } catch (error) {
      setMuted(previous);
      toast.error(
        error instanceof Error ? error.message : "Couldn't update mute",
      );
    } finally {
      setSafetyPending(null);
    }
  }

  async function blockAuthor() {
    if (
      !window.confirm(
        `Block @${post.author.username}? You will unfollow each other and won't be able to view each other's profiles or posts.`,
      )
    ) {
      return;
    }
    setSafetyPending("block");
    try {
      await apiPost<{ blocked: boolean }>(`/api/users/${post.author.id}/block`);
      toast.success(`Blocked @${post.author.username}`);
      onAuthorBlocked?.();
      router.push("/feed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't block user",
      );
    } finally {
      setSafetyPending(null);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={deleting || safetyPending !== null}
              aria-label="Post options"
            />
          }
        >
          {safetyPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <MoreHorizontal className="size-5" />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onClick={copyLink}>
            <Link2 /> Copy link
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setTimeout(() => setReportOpen(true), 0)}
          >
            <Flag /> Report
          </DropdownMenuItem>
          {onSaveToggle && (
            <DropdownMenuItem onClick={onSaveToggle}>
              <Bookmark className={saved ? "fill-current" : undefined} />
              {saved ? "Unsave" : "Save"}
            </DropdownMenuItem>
          )}

          {!isOwner && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void toggleMute()}>
                {muted ? <Volume2 /> : <VolumeX />}
                {muted ? "Unmute author" : "Mute author"}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => void blockAuthor()}
              >
                <Ban /> Block author
              </DropdownMenuItem>
            </>
          )}

          {isOwner && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onEditToggle?.()}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={deleting}
                onClick={handleDelete}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDialog
        targetType="POST"
        targetId={post.id}
        open={reportOpen}
        onOpenChange={setReportOpen}
      />
    </>
  );
}
