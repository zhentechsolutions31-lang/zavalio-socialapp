"use client";

import { PostCollection } from "@/src/components/feed/PostCollection";

export function SavedClient() {
  return (
    <PostCollection
      queryKey={["saved"]}
      endpoint="/api/users/me/saved"
      removeOnUnsaved
      title="Saved"
      titlePrefix=""
      emptyTitle="Nothing saved yet"
      emptyDescription="Tap the bookmark icon on any post to keep it here."
      className="max-w-[630px] px-0 py-0 sm:px-4 sm:py-6"
    />
  );
}
