"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiGet } from "@/src/lib/api";
import { timeAgo } from "@/src/lib/utils";
import type { StoryViewerDTO } from "@/src/types";

interface StoryViewersSheetProps {
  storyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StoryViewersSheet({
  storyId,
  open,
  onOpenChange,
}: StoryViewersSheetProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["stories", storyId, "viewers"],
    queryFn: () =>
      apiGet<{ items: StoryViewerDTO[] }>(`/api/stories/${storyId}/viewers`),
    enabled: open,
  });

  const viewers = data?.items ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[70vh]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Eye className="size-4" />
            Viewers {data ? `(${viewers.length})` : ""}
          </SheetTitle>
          <SheetDescription>People who saw this story.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {isLoading ? (
            <div className="flex justify-center py-8 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : isError ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Couldn&apos;t load viewers.
            </p>
          ) : viewers.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No views yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {viewers.map((viewer) => (
                <li
                  key={viewer.user.id}
                  className="flex items-center gap-3 py-3"
                >
                  <UserAvatar
                    name={viewer.user.name}
                    username={viewer.user.username}
                    avatarUrl={viewer.user.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {viewer.user.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{viewer.user.username}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {timeAgo(viewer.viewedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
