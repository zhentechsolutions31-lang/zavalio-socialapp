"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  BellOff,
  Check,
  CheckCheck,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  SquarePen,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import {
  conversationAvatar,
  conversationTitle,
  messagePreview,
  otherParticipant,
} from "@/src/components/chat/chat-utils";
import { apiDelete, apiGet, apiPatch } from "@/src/lib/api";
import { useChatStore } from "@/src/store/useChatStore";
import { cn, timeAgo } from "@/src/lib/utils";
import type { ConversationDTO } from "@/src/types";

interface ConversationListProps {
  onNewChat: () => void;
}

export function ConversationList({ onNewChat }: ConversationListProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const conversations = useChatStore((state) => state.conversations);
  const presence = useChatStore((state) => state.presence);
  const upsertConversation = useChatStore((state) => state.upsertConversation);
  const updatePreview = useChatStore(
    (state) => state.updateConversationPreview,
  );
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const viewerId = session?.user?.id ?? "";

  async function loadConversations(archived: boolean) {
    const data = await apiGet<{ items: ConversationDTO[] }>(
      `/api/conversations${archived ? "?archived=true" : ""}`,
    );
    useChatStore
      .getState()
      .setConversations(data.items, { archived });
  }

  useEffect(() => {
    let active = true;
    void loadConversations(tab === "archived")
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...conversations]
      .filter((conversation) => {
        if (!term) return true;
        return (
          conversationTitle(conversation, viewerId)
            .toLowerCase()
            .includes(term) ||
          messagePreview(conversation.lastMessage, viewerId)
            .toLowerCase()
            .includes(term)
        );
      })
      .sort((a, b) => {
        const aPinned = a.participants.find(
          (item) => item.userId === viewerId,
        )?.isPinned;
        const bPinned = b.participants.find(
          (item) => item.userId === viewerId,
        )?.isPinned;
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        return (
          new Date(b.lastMessageAt ?? 0).getTime() -
          new Date(a.lastMessageAt ?? 0).getTime()
        );
      });
  }, [conversations, query, viewerId]);

  async function updateFlag(
    conversation: ConversationDTO,
    changes: { isMuted?: boolean; isPinned?: boolean; isArchived?: boolean },
  ) {
    try {
      const data = await apiPatch<{ conversation: ConversationDTO }>(
        `/api/conversations/${conversation.id}`,
        changes,
      );
      upsertConversation(data.conversation);
      if (changes.isArchived !== undefined) {
        setLoading(true);
        await loadConversations(tab === "archived");
        setLoading(false);
      }
    } catch {
      // Keep the previous state; the menu can be used again after the error.
    }
  }

  async function deleteChat(conversation: ConversationDTO) {
    if (
      !window.confirm(
        "Delete this conversation for you? Messages will be removed from your account. This cannot be undone.",
      )
    )
      return;
    try {
      await apiDelete(`/api/conversations/${conversation.id}`);
      useChatStore.getState().removeConversation(conversation.id);
      toast.success("Conversation deleted");
    } catch {
      toast.error("Could not delete conversation.");
    }
  }

  return (
    <section className="border-border bg-background flex h-full min-h-0 flex-col border-r">
      <div className="border-border space-y-3 border-b p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Messages</h1>
          <Button size="icon" onClick={onNewChat} aria-label="New message">
            <SquarePen className="size-5" />
          </Button>
        </div>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search conversations"
            className="pl-9"
            aria-label="Search conversations"
          />
        </div>
        <div className="bg-muted flex gap-1 rounded-lg p-1 text-sm">
          {(["active", "archived"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setLoading(true);
                setTab(value);
              }}
              className={cn(
                "flex-1 rounded-md px-2 py-1.5 font-medium capitalize transition-colors",
                tab === value
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && conversations.length === 0 ? (
          <ul className="divide-border/60 divide-y" aria-label="Loading chats">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-2.5 w-48" />
                </div>
              </li>
            ))}
          </ul>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="bg-muted mb-3 rounded-full p-3">
              <MessageCircle className="text-muted-foreground size-6" />
            </div>
            <p className="text-sm font-medium">
              {query ? "No matching conversations" : `No ${tab} chats`}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              {query
                ? "Try a different name or message."
                : "Start a conversation to see it here."}
            </p>
            {!query && tab === "active" && (
              <Button className="mt-4" variant="outline" onClick={onNewChat}>
                <Plus className="size-4" /> New message
              </Button>
            )}
          </div>
        ) : (
          <ul className="divide-border/60 divide-y">
            {filtered.map((conversation) => {
              const avatar = conversationAvatar(conversation, viewerId);
              const own = conversation.participants.find(
                (item) => item.userId === viewerId,
              );
              const active = pathname === `/messages/${conversation.id}`;
              const otherUserId = conversation.isGroup
                ? undefined
                : otherParticipant(conversation, viewerId)?.userId;
              const isOnline = otherUserId
                ? presence[otherUserId]?.online
                : false;
              const lastMessage = conversation.lastMessage;
              const lastMessageMine =
                lastMessage?.senderId === viewerId;
              return (
                <li
                  key={conversation.id}
                  className={cn(
                    "group hover:bg-accent/50 relative flex items-center gap-3 px-4 py-3 transition-colors",
                    active && "bg-accent",
                  )}
                >
                  <Link
                    href={`/messages/${conversation.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                    onClick={() =>
                      updatePreview({
                        conversationId: conversation.id,
                        lastMessage: conversation.lastMessage,
                        unreadCount: 0,
                      })
                    }
                  >
                    <span className="relative shrink-0">
                      <UserAvatar
                        name={avatar.name}
                        username={avatar.username}
                        avatarUrl={avatar.avatarUrl}
                        size="md"
                      />
                      {isOnline && (
                        <span
                          className="border-background absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 bg-green-500"
                          aria-label="Online"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">
                          {conversationTitle(conversation, viewerId)}
                        </span>
                        {own?.isPinned && (
                          <Pin className="text-muted-foreground size-3 shrink-0" />
                        )}
                        {own?.isMuted && (
                          <BellOff className="text-muted-foreground size-3 shrink-0" />
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        {lastMessageMine &&
                          !lastMessage.id.startsWith("temp:") &&
                          (lastMessage.deliveryStatus === "seen" ? (
                            <CheckCheck className="text-primary size-3.5 shrink-0" />
                          ) : lastMessage.deliveryStatus === "delivered" ? (
                            <CheckCheck className="text-muted-foreground size-3.5 shrink-0" />
                          ) : (
                            <Check className="text-muted-foreground size-3.5 shrink-0" />
                          ))}
                        <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
                          {messagePreview(conversation.lastMessage, viewerId)}
                        </span>
                        {conversation.lastMessageAt && (
                          <span className="text-muted-foreground shrink-0 text-[10px]">
                            {timeAgo(conversation.lastMessageAt)}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                  {(conversation.unreadCount > 0 || own) && (
                    <div className="flex shrink-0 items-center gap-1">
                      {conversation.unreadCount > 0 && (
                        <span
                          className={cn(
                            "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold",
                            own?.isMuted
                              ? "bg-muted text-muted-foreground"
                              : "bg-primary text-primary-foreground",
                          )}
                        >
                          {conversation.unreadCount > 99
                            ? "99+"
                            : conversation.unreadCount}
                        </span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Conversation options"
                            />
                          }
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() =>
                              void updateFlag(conversation, {
                                isPinned: !own?.isPinned,
                              })
                            }
                          >
                            <Pin className="size-4" />
                            {own?.isPinned ? "Unpin chat" : "Pin chat"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              void updateFlag(conversation, {
                                isMuted: !own?.isMuted,
                              })
                            }
                          >
                            <BellOff className="size-4" />
                            {own?.isMuted ? "Unmute chat" : "Mute chat"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              void updateFlag(conversation, {
                                isArchived: tab !== "archived",
                              })
                            }
                          >
                            <Archive className="size-4" />
                            {tab === "archived"
                              ? "Unarchive chat"
                              : "Archive chat"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => void deleteChat(conversation)}
                          >
                            <Trash2 className="size-4" />
                            Delete chat
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
