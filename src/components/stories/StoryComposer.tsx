"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { apiPost } from "@/src/lib/api";
import { uploadToCloudinary } from "@/src/lib/upload";
import { cn } from "@/src/lib/utils";
import { useStoryStore } from "@/src/store/useStoryStore";
import type { StoryDTO } from "@/src/types";

const STORY_CAPTION_MAX = 200;
const STORY_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const STORY_VIDEO_MAX_BYTES = 100 * 1024 * 1024;

export function StoryComposer() {
  const isOpen = useStoryStore((s) => s.isComposerOpen);
  const setComposerOpen = useStoryStore((s) => s.setComposerOpen);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<"IMAGE" | "VIDEO" | null>(null);
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState("");
  const [posting, setPosting] = useState(false);

  const reset = useCallback(() => {
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setMediaType(null);
    setRemoteUrl(null);
    setProgress(0);
    setUploading(false);
    setCaption("");
    setPosting(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      toast.error("Choose a photo or video");
      return;
    }
    const maxBytes = isVideo ? STORY_VIDEO_MAX_BYTES : STORY_IMAGE_MAX_BYTES;
    if (file.size > maxBytes) {
      toast.error(
        `${isVideo ? "Videos" : "Images"} must be ${Math.round(maxBytes / (1024 * 1024))}MB or smaller`,
      );
      return;
    }

    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    setMediaType(isVideo ? "VIDEO" : "IMAGE");
    setRemoteUrl(null);
    setProgress(0);
    setUploading(true);

    uploadToCloudinary(file, "stories", (percent) => setProgress(percent))
      .then((uploaded) => {
        setRemoteUrl(uploaded.url);
        setMediaType(uploaded.type);
        setUploading(false);
        setProgress(100);
      })
      .catch((error: unknown) => {
        setUploading(false);
        toast.error(
          error instanceof Error ? error.message : "Upload failed. Try again.",
        );
      });
  }, []);

  const close = useCallback(() => {
    setComposerOpen(false);
    reset();
  }, [reset, setComposerOpen]);

  const canPost =
    !!remoteUrl && !!mediaType && !uploading && !posting && previewUrl;

  const post = useCallback(async () => {
    if (!remoteUrl || !mediaType) return;
    setPosting(true);
    try {
      await apiPost<{ story: StoryDTO }>("/api/stories", {
        mediaUrl: remoteUrl,
        mediaType,
        caption: caption.trim() || undefined,
      });
      toast.success("Story shared");
      queryClient.invalidateQueries({ queryKey: ["stories", "feed"] });
      close();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to share story",
      );
      setPosting(false);
    }
  }, [caption, close, mediaType, queryClient, remoteUrl]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => (open ? setComposerOpen(true) : close())}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add to your story</DialogTitle>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(event) => handleFile(event.target.files?.[0])}
        />

        {previewUrl ? (
          <div className="relative aspect-[9/16] max-h-[60vh] w-full overflow-hidden rounded-xl bg-black">
            {mediaType === "VIDEO" ? (
              <video
                src={previewUrl}
                className="h-full w-full object-contain"
                muted
                playsInline
                autoPlay
              />
            ) : (
              <Image
                src={previewUrl}
                alt="Story preview"
                fill
                sizes="400px"
                className="object-contain"
                unoptimized
              />
            )}

            {uploading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
                <Loader2 className="size-6 animate-spin" />
                <span className="text-sm">{progress}%</span>
              </div>
            )}

            {!uploading && (
              <button
                type="button"
                onClick={reset}
                aria-label="Remove media"
                className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex aspect-[9/16] max-h-[50vh] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 text-muted-foreground hover:bg-muted"
          >
            <ImagePlus className="size-8" />
            <span className="text-sm">Select a photo or video</span>
          </button>
        )}

        <div className="space-y-1">
          <Input
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={STORY_CAPTION_MAX}
            placeholder="Add a caption (optional)"
          />
          <div
            className={cn(
              "text-right text-xs tabular-nums",
              caption.length >= STORY_CAPTION_MAX
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {caption.length}/{STORY_CAPTION_MAX}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {previewUrl && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4" />
              Change
            </Button>
          )}
          <Button type="button" onClick={post} disabled={!canPost}>
            {posting ? "Sharing…" : "Share to story"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
