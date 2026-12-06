"use client";

import { useState } from "react";
import { PostCollection } from "@/src/components/feed/PostCollection";
import { cn } from "@/src/lib/utils";

type Tab = "posts" | "media" | "saved" | "liked";

interface ProfileTabsProps {
  username: string;
  isOwnProfile: boolean;
}

export function ProfileTabs({ username, isOwnProfile }: ProfileTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("posts");

  const tabs: { key: Tab; label: string; onlyOwn?: boolean }[] = [
    { key: "posts", label: "Posts" },
    { key: "media", label: "Media" },
    { key: "saved", label: "Saved", onlyOwn: true },
    { key: "liked", label: "Liked", onlyOwn: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.onlyOwn || isOwnProfile);
  const encodedUsername = encodeURIComponent(username);

  return (
    <div>
      {/* Tab bar */}
      <div className="border-border flex border-b px-4">
        {visibleTabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "-mb-px border-b-2 px-4 py-3 text-sm font-medium transition-colors",
              activeTab === tab.key
                ? "border-primary text-primary"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "posts" && (
        <PostCollection
          queryKey={["profile-posts", username]}
          endpoint={`/api/users/${encodedUsername}/posts`}
          emptyTitle="No posts yet"
          emptyDescription="When posts are shared, they'll appear here."
        />
      )}

      {activeTab === "media" && (
        <PostCollection
          queryKey={["profile-media", username]}
          endpoint={`/api/users/${encodedUsername}/posts?mediaOnly=1`}
          layout="grid"
          emptyTitle="No media yet"
          emptyDescription="Photos and videos will show up here."
        />
      )}

      {activeTab === "saved" && isOwnProfile && (
        <PostCollection
          queryKey={["saved"]}
          endpoint="/api/users/me/saved"
          removeOnUnsaved
          emptyTitle="Nothing saved yet"
          emptyDescription="Tap the bookmark icon on any post to save it."
        />
      )}

      {activeTab === "liked" && isOwnProfile && (
        <PostCollection
          queryKey={["liked"]}
          endpoint="/api/users/me/liked"
          emptyTitle="No liked posts yet"
          emptyDescription="Posts you like will appear here."
        />
      )}
    </div>
  );
}
