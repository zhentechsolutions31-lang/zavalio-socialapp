"use client";

import Image from "next/image";
import Link from "next/link";
import { Images, Play } from "lucide-react";
import { cn } from "@/src/lib/utils";
import type { PostDTO } from "@/src/types";

interface PostGridProps {
  posts: PostDTO[];
  className?: string;
}

function GridTile({ post }: { post: PostDTO }) {
  const first = post.media[0];
  return (
    <Link
      href={`/post/${post.id}`}
      className="group bg-muted relative block aspect-square overflow-hidden"
    >
      {first ? (
        first.type === "VIDEO" ? (
          <video
            src={first.url}
            className="h-full w-full object-cover"
            muted
            playsInline
            preload="metadata"
          />
        ) : (
          <Image
            src={first.url}
            alt={post.caption ?? "Post media"}
            fill
            sizes="(max-width: 768px) 33vw, 200px"
            className="object-cover transition-transform duration-200 group-hover:scale-105"
          />
        )
      ) : (
        <div className="bg-secondary text-muted-foreground flex h-full w-full items-center justify-center p-2 text-center text-xs">
          <span className="line-clamp-4">{post.caption ?? "Post"}</span>
        </div>
      )}

      {post.media.length > 1 ? (
        <Images className="absolute top-1.5 right-1.5 size-4 text-white drop-shadow" />
      ) : first?.type === "VIDEO" ? (
        <Play className="absolute top-1.5 right-1.5 size-4 fill-current text-white drop-shadow" />
      ) : null}
    </Link>
  );
}

/** Presentational 3-column media grid. Data is supplied by PostCollection. */
export function PostGrid({ posts, className }: PostGridProps) {
  return (
    <div className={cn("grid grid-cols-3 gap-0.5 sm:gap-1", className)}>
      {posts.map((post) => (
        <GridTile key={post.id} post={post} />
      ))}
    </div>
  );
}
