"use client";

import { create } from "zustand";
import type { SharedPostPreview } from "@/src/types";

interface UIState {
  /** Whether the mobile compose-post modal is open */
  isComposeOpen: boolean;
  setComposeOpen: (open: boolean) => void;

  /** Theme override: "light" | "dark" | null (null = system) */
  theme: "light" | "dark" | null;
  setTheme: (theme: "light" | "dark" | null) => void;

  /** Currently open chat conversationId (for notification suppression client-side) */
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;

  notificationCount: number;
  setNotificationCount: (count: number) => void;

  /** Post selected from a feed for sharing into a conversation */
  sharePost: SharedPostPreview | null;
  setSharePost: (post: SharedPostPreview | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  isComposeOpen: false,
  setComposeOpen: (open) => set({ isComposeOpen: open }),

  theme: null,
  setTheme: (theme) => {
    set({ theme });
    if (typeof window === "undefined") return;
    if (theme === null) {
      localStorage.removeItem("theme");
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle("dark", dark);
    } else {
      localStorage.setItem("theme", theme);
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
  },

  activeConversationId: null,
  setActiveConversationId: (id) => set({ activeConversationId: id }),

  notificationCount: 0,
  setNotificationCount: (count) => set({ notificationCount: count }),

  sharePost: null,
  setSharePost: (sharePost) => set({ sharePost }),
}));
