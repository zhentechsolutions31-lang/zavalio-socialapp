"use client";

import dynamic from "next/dynamic";
import { useStoryStore } from "@/src/store/useStoryStore";

// Lazy-load the story overlay + composer so their code only ships once the
// user actually opens a story or the composer.
const StoryViewer = dynamic(
  () =>
    import("@/src/components/stories/StoryViewer").then((m) => m.StoryViewer),
  { ssr: false },
);

const StoryComposer = dynamic(
  () =>
    import("@/src/components/stories/StoryComposer").then(
      (m) => m.StoryComposer,
    ),
  { ssr: false },
);

export function StoriesLazy() {
  const viewerOpen = useStoryStore((s) => s.viewerIndex !== null);
  const composerOpen = useStoryStore((s) => s.isComposerOpen);

  return (
    <>
      {composerOpen && <StoryComposer />}
      {viewerOpen && <StoryViewer />}
    </>
  );
}
