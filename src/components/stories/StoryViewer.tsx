"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { Eye, Send, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiPost } from "@/src/lib/api";
import { cn, timeAgo } from "@/src/lib/utils";
import { useStoryStore } from "@/src/store/useStoryStore";
import { StoryViewersSheet } from "@/src/components/stories/StoryViewersSheet";

const IMAGE_DURATION_MS = 5000;

export function StoryViewer() {
  const { data: session } = useSession();
  const me = session?.user;

  const feed = useStoryStore((s) => s.feed);
  const viewerIndex = useStoryStore((s) => s.viewerIndex);
  const closeViewer = useStoryStore((s) => s.closeViewer);
  const openViewer = useStoryStore((s) => s.openViewer);
  const markViewed = useStoryStore((s) => s.markViewed);

  const [storyIndex, setStoryIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(true);
  const [reply, setReply] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const touchStartY = useRef<number | null>(null);

  const group = viewerIndex !== null ? feed[viewerIndex] : undefined;
  const stories = group?.stories ?? [];
  const story = stories[storyIndex];
  const isOwn = group?.author.id === me?.id;

  // Reset to the first unseen story whenever a new author group is opened.
  useEffect(() => {
    if (viewerIndex === null) return;
    const current = useStoryStore.getState().feed[viewerIndex];
    const firstUnseen = current?.stories.findIndex((s) => !s.viewedByMe) ?? 0;
    setStoryIndex(firstUnseen >= 0 ? firstUnseen : 0);
    setProgress(0);
    setPaused(false);
    setMuted(true);
    setReply("");
  }, [viewerIndex]);

  const goNext = useCallback(() => {
    const feedNow = useStoryStore.getState().feed;
    const current = viewerIndex !== null ? feedNow[viewerIndex] : undefined;
    if (!current) {
      closeViewer();
      return;
    }
    if (storyIndex < current.stories.length - 1) {
      setStoryIndex(storyIndex + 1);
      setProgress(0);
      return;
    }
    if (viewerIndex !== null && viewerIndex < feedNow.length - 1) {
      openViewer(viewerIndex + 1);
      return;
    }
    closeViewer();
  }, [viewerIndex, storyIndex, closeViewer, openViewer]);

  const goPrev = useCallback(() => {
    const feedNow = useStoryStore.getState().feed;
    if (storyIndex > 0) {
      setStoryIndex(storyIndex - 1);
      setProgress(0);
      return;
    }
    if (viewerIndex !== null && viewerIndex > 0) {
      const prevGroup = feedNow[viewerIndex - 1];
      openViewer(viewerIndex - 1);
      setStoryIndex(Math.max(0, (prevGroup?.stories.length ?? 1) - 1));
      return;
    }
    setProgress(0);
  }, [viewerIndex, storyIndex, openViewer]);

  const goNextRef = useRef(goNext);
  goNextRef.current = goNext;

  // Mark the active story viewed (and record it server-side).
  useEffect(() => {
    const active = useStoryStore.getState().feed[viewerIndex ?? -1]?.stories[
      storyIndex
    ];
    if (!active || !group) return;
    if (group.author.id === me?.id || active.viewedByMe) return;
    markViewed(group.author.id, active.id);
    void apiPost(`/api/stories/${active.id}/view`).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id, viewerIndex, storyIndex]);

  // Image auto-advance timer (pausable).
  useEffect(() => {
    if (!story || story.mediaType === "VIDEO") return;
    elapsedRef.current = 0;
    setProgress(0);
    if (paused) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (paused) {
        last = now;
      } else {
        elapsedRef.current += now - last;
        last = now;
        const next = Math.min(1, elapsedRef.current / IMAGE_DURATION_MS);
        setProgress(next);
        if (next >= 1) {
          goNextRef.current();
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [story?.id, story?.mediaType, paused]);

  // Video play/pause + progress.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || story?.mediaType !== "VIDEO") return;
    if (paused) video.pause();
    else void video.play().catch(() => undefined);
  }, [paused, story?.id, story?.mediaType]);

  // Lock background scroll while open.
  useEffect(() => {
    if (viewerIndex === null) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [viewerIndex]);

  // Keyboard navigation.
  useEffect(() => {
    if (viewerIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeViewer();
      else if (event.key === "ArrowRight") goNextRef.current();
      else if (event.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerIndex, closeViewer, goPrev]);

  const sendReply = useCallback(async () => {
    const body = reply.trim();
    if (!body || !story || sendingReply) return;
    setSendingReply(true);
    try {
      await apiPost(`/api/stories/${story.id}/reply`, { body });
      toast.success("Reply sent");
      setReply("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send");
    } finally {
      setSendingReply(false);
    }
  }, [reply, sendingReply, story]);

  if (viewerIndex === null || !group || !story) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-black text-white"
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerLeave={() => setPaused(false)}
      onTouchStart={(event) => {
        touchStartY.current = event.touches[0].clientY;
      }}
      onTouchEnd={(event) => {
        if (touchStartY.current === null) return;
        const delta = event.changedTouches[0].clientY - touchStartY.current;
        if (delta > 80) closeViewer();
        touchStartY.current = null;
      }}
    >
      {/* Segmented progress bars */}
      <div className="absolute top-2 right-0 left-0 z-20 flex gap-1 px-2">
        {stories.map((item, index) => (
          <span
            key={item.id}
            className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
          >
            <span
              className="block h-full bg-white"
              style={{
                width:
                  index < storyIndex
                    ? "100%"
                    : index === storyIndex
                      ? `${Math.round(progress * 100)}%`
                      : "0%",
              }}
            />
          </span>
        ))}
      </div>

      {/* Author header */}
      <div className="absolute top-6 right-0 left-0 z-20 flex items-center gap-3 px-4">
        <UserAvatar
          name={group.author.name}
          username={group.author.username}
          avatarUrl={group.author.avatarUrl}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {group.author.username}
          </p>
          <p className="text-xs text-white/70">{timeAgo(story.createdAt)}</p>
        </div>
        {story.mediaType === "VIDEO" && (
          <button
            type="button"
            aria-label={muted ? "Unmute" : "Mute"}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setMuted((value) => !value)}
            className="rounded-full bg-black/40 p-2 hover:bg-black/60"
          >
            {muted ? (
              <VolumeX className="size-4" />
            ) : (
              <Volume2 className="size-4" />
            )}
          </button>
        )}
        {isOwn && (
          <button
            type="button"
            aria-label="View viewers"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setViewersOpen(true)}
            className="flex items-center gap-1 rounded-full bg-black/40 px-2 py-2 text-xs hover:bg-black/60"
          >
            <Eye className="size-4" />
            {story.viewsCount ?? 0}
          </button>
        )}
        <button
          type="button"
          aria-label="Close"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={closeViewer}
          className="rounded-full bg-black/40 p-2 hover:bg-black/60"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Media */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {story.mediaType === "VIDEO" ? (
          <video
            ref={videoRef}
            src={story.mediaUrl}
            className="max-h-full max-w-full"
            muted={muted}
            playsInline
            autoPlay
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (video.duration) {
                setProgress(video.currentTime / video.duration);
              }
            }}
            onEnded={() => goNextRef.current()}
          />
        ) : (
          <Image
            src={story.mediaUrl}
            alt={story.caption ?? "Story"}
            fill
            sizes="100vw"
            className="object-contain"
            unoptimized
            priority
          />
        )}

        {/* Tap zones */}
        <button
          type="button"
          aria-label="Previous story"
          onClick={goPrev}
          className="absolute inset-y-0 left-0 w-1/3"
        />
        <button
          type="button"
          aria-label="Next story"
          onClick={() => goNextRef.current()}
          className="absolute inset-y-0 right-0 w-1/3"
        />
      </div>

      {/* Caption */}
      {story.caption && (
        <p className="absolute bottom-24 left-0 z-20 w-full px-6 text-center text-sm text-white/90">
          {story.caption}
        </p>
      )}

      {/* Footer: reply (others) or viewers (own) */}
      <div className="z-20 px-4 pb-6">
        {isOwn ? (
          <button
            type="button"
            onClick={() => setViewersOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-white/30 py-2.5 text-sm hover:bg-white/10"
          >
            <Eye className="size-4" />
            {story.viewsCount ?? 0} views
          </button>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendReply();
            }}
            className="flex items-center gap-2"
          >
            <input
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder={`Reply to ${group.author.username}…`}
              maxLength={1000}
              className={cn(
                "min-w-0 flex-1 rounded-full border border-white/30 bg-transparent px-4 py-2.5 text-sm outline-none",
                "placeholder:text-white/60 focus:border-white/60",
              )}
            />
            <button
              type="submit"
              aria-label="Send reply"
              disabled={!reply.trim() || sendingReply}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            >
              <Send className="size-4" />
            </button>
          </form>
        )}
      </div>

      <StoryViewersSheet
        storyId={story.id}
        open={viewersOpen}
        onOpenChange={setViewersOpen}
      />
    </div>
  );
}
