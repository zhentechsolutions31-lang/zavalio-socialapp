"use client";

import { PostCollection } from "@/src/components/feed/PostCollection";

export function HashtagClient({ tag }: { tag: string }) {
  return (
    <PostCollection
      queryKey={["hashtag", tag]}
      endpoint={`/api/hashtags/${encodeURIComponent(tag)}`}
      layout="grid"
      title={tag}
      emptyTitle="No posts with this hashtag"
      emptyDescription="Be the first to share something with this tag."
      emptyCta={{ label: "Create a post", href: "/feed" }}
      className="max-w-[960px]"
    />
  );
}
