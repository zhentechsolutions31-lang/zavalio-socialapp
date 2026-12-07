"use client";

import { PostCollection } from "@/src/components/feed/PostCollection";

export function ExploreClient() {
  return (
    <PostCollection
      queryKey={["explore"]}
      endpoint="/api/posts/explore?mediaOnly=1"
      layout="grid"
      emptyTitle="Nothing to explore yet"
      emptyDescription="Public posts with photos and videos will appear here."
      emptyCta={{ label: "Find people", href: "/suggestions" }}
      className="max-w-[960px]"
    />
  );
}
