"use client";

import { useEffect, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiGet } from "@/src/lib/api";
import { cn } from "@/src/lib/utils";
import { useStoryStore } from "@/src/store/useStoryStore";
import type { StoryFeedItem } from "@/src/types";

function Ring({
  unseen,
  children,
}: {
  unseen: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "block rounded-full p-[2px]",
        unseen
          ? "bg-gradient-to-tr from-violet-600 to-fuchsia-500"
          : "bg-zinc-300 dark:bg-zinc-700",
      )}
    >
      <span className="block rounded-full bg-background p-[2px]">
        {children}
      </span>
    </span>
  );
}

// Horizontal avatar row on home: own avatar with + (create), then authors with active stories.
export function StoryTray() {
  const { data: session } = useSession();
  const feed = useStoryStore((s) => s.feed);
  const setFeed = useStoryStore((s) => s.setFeed);
  const openViewer = useStoryStore((s) => s.openViewer);
  const setComposerOpen = useStoryStore((s) => s.setComposerOpen);

  const { data } = useQuery({
    queryKey: ["stories", "feed"],
    queryFn: () => apiGet<{ items: StoryFeedItem[] }>("/api/stories/feed"),
  });

  useEffect(() => {
    if (data) setFeed(data.items);
  }, [data, setFeed]);

  const me = session?.user;
  const ownIndex = feed.findIndex((group) => group.author.id === me?.id);
  const others = feed
    .map((group, index) => ({ group, index }))
    .filter(({ group }) => group.author.id !== me?.id);

  return (
    <div className="flex gap-4 overflow-x-auto border-b border-border px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {me && (
        <button
          type="button"
          onClick={() =>
            ownIndex >= 0 ? openViewer(ownIndex) : setComposerOpen(true)
          }
          className="flex w-16 shrink-0 flex-col items-center gap-1"
        >
          <span className="relative">
            <Ring unseen={false}>
              <UserAvatar
                name={me.name ?? "?"}
                username={me.username}
                avatarUrl={me.avatarUrl}
                size="lg"
              />
            </Ring>
            <span
              role="button"
              tabIndex={0}
              aria-label="Add to your story"
              onClick={(event) => {
                event.stopPropagation();
                setComposerOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.stopPropagation();
                  setComposerOpen(true);
                }
              }}
              className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background"
            >
              <Plus className="size-3.5" />
            </span>
          </span>
          <span className="w-full truncate text-center text-xs text-muted-foreground">
            Your story
          </span>
        </button>
      )}

      {others.map(({ group, index }) => (
        <button
          key={group.author.id}
          type="button"
          onClick={() => openViewer(index)}
          className="flex w-16 shrink-0 flex-col items-center gap-1"
        >
          <Ring unseen={group.hasUnseen}>
            <UserAvatar
              name={group.author.name}
              username={group.author.username}
              avatarUrl={group.author.avatarUrl}
              size="lg"
            />
          </Ring>
          <span className="w-full truncate text-center text-xs">
            {group.author.username}
          </span>
        </button>
      ))}
    </div>
  );
}
