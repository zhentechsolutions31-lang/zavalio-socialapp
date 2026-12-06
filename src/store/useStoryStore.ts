"use client";

import { create } from "zustand";
import type { StoryFeedItem } from "@/src/types";

interface StoryState {
  /** Latest story feed (grouped by author, own first). */
  feed: StoryFeedItem[];
  setFeed: (feed: StoryFeedItem[]) => void;

  /** Index into `feed` of the currently open author group, or null. */
  viewerIndex: number | null;
  openViewer: (groupIndex: number) => void;
  closeViewer: () => void;

  isComposerOpen: boolean;
  setComposerOpen: (open: boolean) => void;

  /** Mark a story seen locally so its ring turns zinc without a refetch. */
  markViewed: (authorId: string, storyId: string) => void;
}

export const useStoryStore = create<StoryState>((set) => ({
  feed: [],
  setFeed: (feed) => set({ feed }),

  viewerIndex: null,
  openViewer: (groupIndex) => set({ viewerIndex: groupIndex }),
  closeViewer: () => set({ viewerIndex: null }),

  isComposerOpen: false,
  setComposerOpen: (open) => set({ isComposerOpen: open }),

  markViewed: (authorId, storyId) =>
    set((state) => ({
      feed: state.feed.map((group) =>
        group.author.id === authorId
          ? {
              ...group,
              hasUnseen: false,
              stories: group.stories.map((story) =>
                story.id === storyId ? { ...story, viewedByMe: true } : story,
              ),
            }
          : group,
      ),
    })),
}));
