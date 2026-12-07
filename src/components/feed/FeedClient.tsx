"use client";

import { PostCollection } from "@/src/components/feed/PostCollection";
import { SuggestionsList } from "@/src/components/social/SuggestionsList";
import { StoryTray } from "@/src/components/stories/StoryTray";

export function FeedClient() {
  return (
    <div className="mx-auto flex w-full max-w-[1040px] items-start justify-center gap-6 px-0 sm:px-4">
      <div className="w-full max-w-[630px] min-w-0">
        <StoryTray />
        <PostCollection
          queryKey={["feed"]}
          endpoint="/api/posts/feed"
          showComposer
          emptyTitle="Follow people to see their posts"
          emptyDescription="Posts from people you follow will show up here."
          emptyCta={{ label: "Find people", href: "/suggestions" }}
          className="max-w-[630px] px-0 py-0 sm:px-0 sm:py-6"
        />
      </div>
      <aside className="sticky top-6 hidden w-80 shrink-0 xl:block">
        <SuggestionsList variant="rail" />
      </aside>
    </div>
  );
}
