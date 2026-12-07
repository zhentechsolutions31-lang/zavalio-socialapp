"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Heart, VolumeX } from "lucide-react";
import { cn } from "@/src/lib/utils";
import type { PostMediaDTO } from "@/src/types";

interface PostMediaProps {
  media: PostMediaDTO[];
  onDoubleTapLike?: () => void;
  className?: string;
}

const DOUBLE_TAP_MS = 300;

/** Autoplaying, tap-to-unmute video used when a post has a single video. */
function PostVideo({
  src,
  onDoubleTapLike,
  className,
}: {
  src: string;
  onDoubleTapLike?: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [showControls, setShowControls] = useState(false);
  const lastTapRef = useRef(0);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.play().catch(() => {});
          } else {
            el.pause();
          }
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Single tap toggles controls/unmute; a second tap within the window is a
  // double-tap-to-like, so the single-tap action waits out the window.
  function handleClick() {
    if (!onDoubleTapLike) {
      setShowControls(true);
      setMuted((m) => !m);
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      if (singleTapTimer.current) {
        clearTimeout(singleTapTimer.current);
        singleTapTimer.current = null;
      }
      onDoubleTapLike();
      return;
    }
    lastTapRef.current = now;
    singleTapTimer.current = setTimeout(() => {
      singleTapTimer.current = null;
      setShowControls(true);
      setMuted((m) => !m);
    }, DOUBLE_TAP_MS);
  }

  return (
    <div className={cn("relative aspect-[4/5] w-full bg-black", className)}>
      <video
        ref={ref}
        src={src}
        className="h-full w-full object-contain"
        muted={muted}
        loop
        playsInline
        controls={showControls}
        onClick={showControls ? undefined : handleClick}
      />
      {muted && !showControls && (
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/60 p-1.5 text-white">
          <VolumeX className="size-4" />
        </div>
      )}
    </div>
  );
}

/**
 * Media block for a post. Renders a single video player or a scroll-snap image
 * carousel with a dots indicator. A double-tap anywhere fires `onDoubleTapLike`
 * and plays a brief heart overlay animation.
 */
export function PostMedia({ media, onDoubleTapLike, className }: PostMediaProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef(0);
  const heartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showHeart, setShowHeart] = useState(false);

  useEffect(() => {
    return () => {
      if (heartTimer.current) clearTimeout(heartTimer.current);
    };
  }, []);

  const triggerLike = useCallback(() => {
    onDoubleTapLike?.();
    setShowHeart(true);
    if (heartTimer.current) clearTimeout(heartTimer.current);
    heartTimer.current = setTimeout(() => setShowHeart(false), 800);
  }, [onDoubleTapLike]);

  const handleTap = useCallback(() => {
    if (!onDoubleTapLike) return;
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      triggerLike();
    } else {
      lastTapRef.current = now;
    }
  }, [onDoubleTapLike, triggerLike]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    setActiveIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  if (media.length === 0) return null;

  const isSingleVideo = media.length === 1 && media[0].type === "VIDEO";

  return (
    <div className={cn("relative bg-black", className)}>
      {isSingleVideo ? (
        <PostVideo src={media[0].url} onDoubleTapLike={triggerLike} />
      ) : (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onClick={handleTap}
          className="scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
        >
          {media.map((m, i) => (
            <div
              key={m.id}
              className="relative aspect-[4/5] w-full shrink-0 snap-center"
            >
              <Image
                src={m.url}
                alt={`Post media ${i + 1}`}
                fill
                sizes="(max-width: 768px) 100vw, 600px"
                className="object-cover"
                draggable={false}
              />
            </div>
          ))}
        </div>
      )}

      {!isSingleVideo && media.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {media.map((m, i) => (
            <span
              key={m.id}
              className={cn(
                "size-1.5 rounded-full transition-colors",
                i === activeIndex ? "bg-white" : "bg-white/40",
              )}
            />
          ))}
        </div>
      )}

      {showHeart && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Heart className="size-24 animate-in fill-white text-white drop-shadow-lg zoom-in fade-in duration-200" />
        </div>
      )}
    </div>
  );
}
