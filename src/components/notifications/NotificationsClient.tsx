"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { isToday, isYesterday } from "date-fns";
import { NotificationRow } from "@/src/components/notifications/NotificationRow";
import { Button, buttonVariants } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useSocket } from "@/src/hooks/useSocket";
import { apiGet, apiPost } from "@/src/lib/api";
import { SOCKET_EVENTS } from "@/src/lib/constants";
import { useUIStore } from "@/src/store/useUIStore";
import type { NotificationDTO, PaginatedResponse } from "@/src/types";

function groupNotifications(items: NotificationDTO[]) {
  const today: NotificationDTO[] = [];
  const yesterday: NotificationDTO[] = [];
  const earlier: NotificationDTO[] = [];
  for (const item of items) {
    const date = new Date(item.createdAt);
    if (isToday(date)) today.push(item);
    else if (isYesterday(date)) yesterday.push(item);
    else earlier.push(item);
  }
  return [
    { label: "Today", items: today },
    { label: "Yesterday", items: yesterday },
    { label: "Earlier", items: earlier },
  ].filter((group) => group.items.length > 0);
}

export function NotificationsClient() {
  const { socket } = useSocket();
  const setNotificationCount = useUIStore((state) => state.setNotificationCount);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const markedReadRef = useRef(false);

  const fetchFirstPage = useCallback(async () => {
    const data = await apiGet<PaginatedResponse<NotificationDTO>>(
      "/api/notifications",
    );
    setItems(data.items);
    setNextCursor(data.nextCursor);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiGet<PaginatedResponse<NotificationDTO>>(
          "/api/notifications",
        );
        if (!active) return;
        setItems(data.items);
        setNextCursor(data.nextCursor);
        setStatus("ready");
      } catch {
        if (active) setStatus("error");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Opening the page clears the unread badge.
  useEffect(() => {
    if (markedReadRef.current) return;
    markedReadRef.current = true;
    void (async () => {
      try {
        await apiPost("/api/notifications/read-all");
        setNotificationCount(0);
        socket?.emit("notification:sync");
      } catch {
        // Badge stays; a later sync will reconcile.
      }
    })();
  }, [setNotificationCount, socket]);

  // Prepend notifications that arrive while the page is open.
  useEffect(() => {
    if (!socket) return;
    const onNew = (notification: NotificationDTO) => {
      if (!notification || typeof notification.id !== "string") return;
      setItems((prev) =>
        prev.some((item) => item.id === notification.id)
          ? prev
          : [notification, ...prev],
      );
    };
    socket.on(SOCKET_EVENTS.NOTIFICATION_NEW, onNew);
    return () => {
      socket.off(SOCKET_EVENTS.NOTIFICATION_NEW, onNew);
    };
  }, [socket]);

  const handleChanged = useCallback(() => {
    void fetchFirstPage().catch(() => {
      toast.error("Couldn't refresh notifications");
    });
  }, [fetchFirstPage]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await apiGet<PaginatedResponse<NotificationDTO>>(
        `/api/notifications?cursor=${encodeURIComponent(nextCursor)}`,
      );
      setItems((prev) => [...prev, ...data.items]);
      setNextCursor(data.nextCursor);
    } catch {
      toast.error("Couldn't load more notifications");
    } finally {
      setLoadingMore(false);
    }
  }

  const groups = useMemo(() => groupNotifications(items), [items]);

  if (status === "loading") {
    return (
      <div
        className="divide-border divide-y"
        aria-label="Loading notifications"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 py-4">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-2.5 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (status === "error") {
    return (
      <p className="text-muted-foreground py-16 text-center text-sm">
        Couldn&apos;t load notifications. Pull back in a moment.
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <div className="bg-muted flex size-14 items-center justify-center rounded-full">
          <Bell className="text-muted-foreground size-6" />
        </div>
        <p className="font-medium">No notifications yet</p>
        <p className="text-muted-foreground max-w-xs text-sm">
          Likes, comments, follows, and mentions will show up here.
        </p>
        <Link
          href="/explore"
          className={buttonVariants({ variant: "default" })}
        >
          Explore posts
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.label}>
          <h2 className="text-muted-foreground mb-1 px-1 text-xs font-semibold uppercase tracking-wide">
            {group.label}
          </h2>
          <div className="border-border bg-card divide-border divide-y overflow-hidden rounded-2xl border">
            {group.items.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onChanged={handleChanged}
              />
            ))}
          </div>
        </section>
      ))}

      {nextCursor && (
        <div className="flex justify-center pb-4">
          <Button
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? <Loader2 className="animate-spin" /> : null}
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
