"use client";

import { Fragment } from "react";
import Link from "next/link";
import { cn } from "@/src/lib/utils";

interface RichTextProps {
  text: string;
  className?: string;
}

// Capture #hashtags and @mentions as separate tokens so `split` keeps them.
const TOKEN_RE = /(#[\p{L}\p{N}_]+|@[a-zA-Z0-9._]+)/gu;

/**
 * Renders plain text, preserving whitespace, and links up `#hashtag`s and
 * `@username`s to their respective routes.
 */
export function RichText({ text, className }: RichTextProps) {
  const parts = text.split(TOKEN_RE);

  return (
    <span className={cn("whitespace-pre-wrap break-words", className)}>
      {parts.map((part, i) => {
        if (part.length > 1 && part.startsWith("#")) {
          return (
            <Link
              key={i}
              href={`/hashtag/${part.slice(1).toLowerCase()}`}
              className="text-primary hover:underline"
            >
              {part}
            </Link>
          );
        }
        if (part.length > 1 && part.startsWith("@")) {
          return (
            <Link
              key={i}
              href={`/profile/${part.slice(1).toLowerCase()}`}
              className="text-primary hover:underline"
            >
              {part}
            </Link>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </span>
  );
}
