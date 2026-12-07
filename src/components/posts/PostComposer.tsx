"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useMutation } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MapPin,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiPost } from "@/src/lib/api";
import { CAPTION_MAX, MEDIA_LIMITS } from "@/src/lib/constants";
import { uploadToCloudinary } from "@/src/lib/upload";
import { cn } from "@/src/lib/utils";
import type { PostDTO } from "@/src/types";

interface PostComposerProps {
  onCreated?: (post: PostDTO) => void;
  /** Called with a temporary post to prepend optimistically on submit. */
  onOptimisticCreated?: (post: PostDTO) => void;
  /** Called with the temporary post id to remove it (replaced on success, dropped on error). */
  onOptimisticRemoved?: (id: string) => void;
  autoFocus?: boolean;
}

interface ComposerMedia {
  id: string;
  previewUrl: string;
  remoteUrl: string | null;
  type: "IMAGE" | "VIDEO";
  size: number;
  progress: number;
  uploading: boolean;
  error: string | null;
  width?: number;
  height?: number;
  duration?: number;
}

function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export function PostComposer({
  onCreated,
  onOptimisticCreated,
  onOptimisticRemoved,
  autoFocus,
}: PostComposerProps) {
  const { data: session } = useSession();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const objectUrls = useRef<Set<string>>(new Set());

  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [items, setItems] = useState<ComposerMedia[]>([]);

  // Auto-expanding caption: grow with content up to max-h-36 (144px).
  useEffect(() => {
    const el = captionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [caption]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList);
      const hasVideo = files.some((file) => file.type.startsWith("video/"));

      for (const file of files) {
        const isImage = file.type.startsWith("image/");
        const isVideo = file.type.startsWith("video/");
        if (!isImage && !isVideo) {
          toast.error("Only image and video files can be attached");
          return;
        }
        const maxBytes = isVideo
          ? MEDIA_LIMITS.POST_VIDEO_MAX_BYTES
          : MEDIA_LIMITS.POST_IMAGE_MAX_BYTES;
        if (file.size > maxBytes) {
          const limitMb = Math.round(maxBytes / (1024 * 1024));
          toast.error(`${isVideo ? "Videos" : "Images"} must be ${limitMb}MB or smaller`);
          return;
        }
      }

      if (hasVideo || items.some((item) => item.type === "VIDEO")) {
        if (files.length !== 1 || items.length > 0) {
          toast.error("A post can contain only one video and no other media");
          return;
        }
      } else if (items.length + files.length > MEDIA_LIMITS.MAX_IMAGES_PER_POST) {
        toast.error(
          `You can attach up to ${MEDIA_LIMITS.MAX_IMAGES_PER_POST} images`,
        );
        return;
      }

      const created: ComposerMedia[] = files.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        objectUrls.current.add(previewUrl);
        return {
          id: newId(),
          previewUrl,
          remoteUrl: null,
          type: file.type.startsWith("video/") ? "VIDEO" : "IMAGE",
          size: file.size,
          progress: 0,
          uploading: true,
          error: null,
        };
      });

      setItems((prev) => [...prev, ...created]);

      created.forEach((item, i) => {
        const file = files[i];
        uploadToCloudinary(file, "posts", (percent) => {
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id ? { ...it, progress: percent } : it,
            ),
          );
        })
          .then((uploaded) => {
            setItems((prev) =>
              prev.map((it) =>
                it.id === item.id
                  ? {
                      ...it,
                      remoteUrl: uploaded.url,
                      uploading: false,
                      progress: 100,
                      width: uploaded.width,
                      height: uploaded.height,
                      duration: uploaded.duration,
                    }
                  : it,
              ),
            );
          })
          .catch((err: unknown) => {
            const message =
              err instanceof Error ? err.message : "Upload failed";
            setItems((prev) =>
              prev.map((it) =>
                it.id === item.id
                  ? { ...it, uploading: false, error: message }
                  : it,
              ),
            );
            toast.error(message);
          });
      });
    },
    [items],
  );

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        objectUrls.current.delete(target.previewUrl);
      }
      return prev.filter((it) => it.id !== id);
    });
  }, []);

  const moveItem = useCallback((index: number, direction: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setCaption("");
    setLocation("");
    setItems((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      objectUrls.current.clear();
      return [];
    });
  }, []);

  const mutation = useMutation({
    mutationFn: () => {
      const media = items
        .filter((it) => it.remoteUrl)
        .map((it) => ({
          url: it.remoteUrl as string,
          type: it.type,
          width: it.width,
          height: it.height,
          duration: it.duration,
          size: it.size,
        }));
      return apiPost<{ post: PostDTO }>("/api/posts", {
        caption: caption.trim(),
        location: location.trim() || undefined,
        media,
      });
    },
    onMutate: () => {
      // Submit is only enabled once uploads finish, so every item already
      // has a remote URL — the optimistic post can render real media.
      const tempId = `temp-${newId()}`;
      const tempPost: PostDTO = {
        id: tempId,
        author: {
          id: session?.user?.id ?? "me",
          name: session?.user?.name ?? "You",
          username: session?.user?.username ?? "",
          avatarUrl: session?.user?.avatarUrl ?? null,
          isPrivate: false,
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
        },
        caption: caption.trim() || null,
        location: location.trim() || null,
        media: items
          .filter((it) => it.remoteUrl)
          .map((it, i) => ({
            id: `temp-media-${it.id}`,
            url: it.remoteUrl as string,
            type: it.type,
            width: it.width ?? null,
            height: it.height ?? null,
            duration: it.duration ?? null,
            position: i,
          })),
        likesCount: 0,
        commentsCount: 0,
        likedByMe: false,
        savedByMe: false,
        createdAt: new Date().toISOString(),
        editedAt: null,
      };
      onOptimisticCreated?.(tempPost);
      return { tempId };
    },
    onSuccess: (data, _variables, context) => {
      if (context?.tempId) onOptimisticRemoved?.(context.tempId);
      reset();
      toast.success("Post published");
      onCreated?.(data.post);
    },
    onError: (err, _variables, context) => {
      if (context?.tempId) onOptimisticRemoved?.(context.tempId);
      toast.error(err instanceof Error ? err.message : "Failed to publish post");
    },
  });

  const isUploading = items.some((it) => it.uploading);
  const hasError = items.some((it) => it.error);
  const isVideo = items[0]?.type === "VIDEO";
  const canSubmit =
    !isUploading &&
    !hasError &&
    !mutation.isPending &&
    (caption.trim().length > 0 || items.length > 0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) mutation.mutate();
      }}
      className="space-y-3"
    >
      <div className="flex items-start gap-3">
        <UserAvatar
          name={session?.user?.name ?? "?"}
          username={session?.user?.username}
          avatarUrl={session?.user?.avatarUrl}
          size="md"
        />
        <Textarea
          ref={captionRef}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={CAPTION_MAX}
          placeholder="What's on your mind?"
          autoFocus={autoFocus}
          className="max-h-36 min-h-[44px] resize-none border-0 bg-transparent px-0 focus-visible:ring-0"
        />
      </div>

      {items.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
            isVideo ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3",
          )}
        >
          {items.map((it, i) => (
            <div
              key={it.id}
              className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
            >
              {it.type === "VIDEO" ? (
                <video
                  src={it.previewUrl}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                />
              ) : (
                <Image
                  src={it.previewUrl}
                  alt="Preview"
                  fill
                  sizes="200px"
                  className="object-cover"
                  unoptimized
                />
              )}

              {it.uploading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/50 text-white">
                  <Loader2 className="size-5 animate-spin" />
                  <span className="text-xs">{it.progress}%</span>
                </div>
              )}

              {it.error && (
                <div className="absolute inset-0 flex items-center justify-center bg-destructive/80 p-2 text-center text-xs text-white">
                  {it.error}
                </div>
              )}

              <button
                type="button"
                onClick={() => removeItem(it.id)}
                aria-label="Remove media"
                className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
              >
                <X className="size-3.5" />
              </button>

              {!isVideo && items.length > 1 && (
                <div className="absolute bottom-1 left-1 flex gap-1">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moveItem(i, -1)}
                    aria-label="Move left"
                    className="rounded-full bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={i === items.length - 1}
                    onClick={() => moveItem(i, 1)}
                    aria-label="Move right"
                    className="rounded-full bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Add media"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus className="size-5" />
          Media
        </Button>

        <div className="relative min-w-[140px] flex-1">
          <MapPin className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={100}
            placeholder="Add location"
            className="pl-8"
          />
        </div>

        <span
          className={cn(
            "text-xs tabular-nums",
            caption.length >= CAPTION_MAX
              ? "text-destructive"
              : "text-muted-foreground",
          )}
        >
          {caption.length}/{CAPTION_MAX}
        </span>

        <Button type="submit" disabled={!canSubmit}>
          {mutation.isPending ? "Posting…" : "Post"}
        </Button>
      </div>
    </form>
  );
}
