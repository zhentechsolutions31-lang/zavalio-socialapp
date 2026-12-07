"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type UIEvent,
} from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowDown,
  ArrowLeft,
  ChevronDown,
  Info,
  Loader2,
  Phone,
  Search,
  Video,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { ChatDetailsPanel } from "@/src/components/chat/ChatDetailsPanel";
import { ForwardDialog } from "@/src/components/chat/ForwardDialog";
import { MessageBubble } from "@/src/components/chat/MessageBubble";
import { MessageComposer } from "@/src/components/chat/MessageComposer";
import {
  conversationAvatar,
  conversationTitle,
  otherParticipant,
} from "@/src/components/chat/chat-utils";
import { useSocket, retryChatMessage } from "@/src/hooks/useSocket";
import { useCall } from "@/src/components/calls/CallProvider";
import { SOCKET_EVENTS } from "@/src/lib/constants";
import { apiGet } from "@/src/lib/api";
import { useChatStore } from "@/src/store/useChatStore";
import { useCallStore } from "@/src/store/useCallStore";
import { chatDateLabel, cn, shortTime } from "@/src/lib/utils";
import type { ConversationDTO, MessageDTO } from "@/src/types";

interface ChatWindowProps {
  conversationId: string;
}

// Stable empty reference. Returning a fresh `[]` from a store selector makes
// useSyncExternalStore see a new snapshot every render and loop forever.
const EMPTY_MESSAGES: MessageDTO[] = [];

export function ChatWindow({ conversationId }: ChatWindowProps) {
  const { data: session } = useSession();
  const { socket, socketStatus } = useSocket();
  const { startCall } = useCall();
  const callBusy = useCallStore((state) => state.screenState !== "idle");
  const conversations = useChatStore((state) => state.conversations);
  const messages = useChatStore(
    (state) => state.messages[conversationId] ?? EMPTY_MESSAGES,
  );
  const history = useChatStore((state) => state.history[conversationId]);
  const typing = useChatStore((state) => state.typing[conversationId]);
  const presence = useChatStore((state) => state.presence);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [forwarding, setForwarding] = useState<MessageDTO | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MessageDTO[]>([]);
  const [searching, setSearching] = useState(false);
  const [unreadDividerId, setUnreadDividerId] = useState<string | null>(null);
  const [nearBottom, setNearBottom] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const initialScrollRef = useRef<string | null>(null);
  const initialScrollCompleteRef = useRef(false);
  const nearBottomRef = useRef(true);
  const lastBottomMessageIdRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const viewerId = session?.user?.id ?? "";
  const conversation =
    conversations.find((item) => item.id === conversationId) ?? null;

  useEffect(() => {
    let active = true;
    loadedRef.current = false;
    initialScrollRef.current = null;
    initialScrollCompleteRef.current = false;
    nearBottomRef.current = true;
    lastBottomMessageIdRef.current = null;
    useChatStore.getState().setOpenChatId(conversationId);

    void (async () => {
      try {
        const data = await apiGet<{ conversation: ConversationDTO }>(
          `/api/conversations/${encodeURIComponent(conversationId)}`,
        );
        if (!active) return;
        setError(null);
        useChatStore.getState().upsertConversation(data.conversation);
        loadedRef.current = true;

        const store = useChatStore.getState();
        const cachedHistory = store.history[conversationId];
        if (!cachedHistory) {
          const response = await fetch(
            `/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=50`,
            { credentials: "include", cache: "no-store" },
          );
          if (!response.ok) throw new Error("Could not load messages.");
          const messageData = (await response.json()) as {
            items: MessageDTO[];
            nextCursor: string | null;
            firstUnreadMessageId: string | null;
            lastReadAt: string | null;
          };
          if (!active) return;
          // Merge preserves live or optimistic messages that arrived while the
          // first page was in flight.
          store.setMessages(conversationId, messageData.items, "merge");
          store.setHistoryMeta(conversationId, {
            nextCursor: messageData.nextCursor,
            hasMore: Boolean(messageData.nextCursor),
            firstUnreadMessageId: messageData.firstUnreadMessageId,
            lastReadAt: messageData.lastReadAt,
            loading: false,
          });
          setUnreadDividerId(messageData.firstUnreadMessageId);
        } else {
          setUnreadDividerId(cachedHistory.firstUnreadMessageId);
        }

        if (active) {
          socket?.emit(SOCKET_EVENTS.CONVERSATION_JOIN, { conversationId });
          socket?.emit(SOCKET_EVENTS.CHAT_OPEN, { conversationId });
        }
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load conversation.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      socket?.emit(SOCKET_EVENTS.CHAT_CLOSE, { conversationId });
      if (useChatStore.getState().openChatId === conversationId) {
        useChatStore.getState().setOpenChatId(null);
      }
    };
    // Socket readiness is handled by the shared lifecycle's reconnect refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    if (conversation) loadedRef.current = true;
  }, [conversation]);

  useEffect(() => {
    if (loadedRef.current && !conversation && !loading) {
      setError("You no longer have access to this conversation.");
    }
  }, [conversation, loading]);

  useEffect(() => {
    if (!socket?.connected || loading || messages.length === 0) return;
    const container = scrollRef.current;
    if (!container) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const markVisibleMessagesRead = () => {
      if (document.visibilityState !== "visible") return;
      const viewport = container.getBoundingClientRect();
      let latestVisible: MessageDTO | null = null;
      let latestIndex = -1;

      messages.forEach((message, index) => {
        if (
          message.senderId === viewerId ||
          message.id.startsWith("temp:") ||
          message.seenBy.includes(viewerId)
        ) {
          return;
        }
        const element = document.getElementById(`message-${message.id}`);
        if (!element) return;
        const bounds = element.getBoundingClientRect();
        if (bounds.bottom >= viewport.top && bounds.top <= viewport.bottom) {
          latestVisible = message;
          latestIndex = index;
        }
      });

      if (!latestVisible && nearBottomRef.current) {
        for (let index = messages.length - 1; index >= 0; index -= 1) {
          const message = messages[index];
          if (
            message.senderId !== viewerId &&
            !message.id.startsWith("temp:") &&
            !message.seenBy.includes(viewerId)
          ) {
            latestVisible = message;
            latestIndex = index;
            break;
          }
        }
      }
      if (!latestVisible) return;

      socket.emit(SOCKET_EVENTS.MESSAGE_READ, {
        conversationId,
        upToMessageId: latestVisible.id,
      });
      if (unreadDividerId === latestVisible.id) setUnreadDividerId(null);
      const hasLaterUnread = messages.some(
        (message, index) =>
          index > latestIndex &&
          message.senderId !== viewerId &&
          !message.id.startsWith("temp:") &&
          !message.seenBy.includes(viewerId),
      );
      if (!hasLaterUnread) {
        useChatStore.getState().updateConversationPreview({
          conversationId,
          lastMessage: messages[messages.length - 1] ?? null,
          unreadCount: 0,
        });
      }
    };

    const scheduleRead = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(markVisibleMessagesRead, 500);
    };

    scheduleRead();
    container.addEventListener("scroll", scheduleRead, { passive: true });
    document.addEventListener("visibilitychange", scheduleRead);
    return () => {
      if (timer) clearTimeout(timer);
      container.removeEventListener("scroll", scheduleRead);
      document.removeEventListener("visibilitychange", scheduleRead);
    };
  }, [
    conversationId,
    loading,
    messages,
    socket,
    unreadDividerId,
    viewerId,
  ]);

  useEffect(() => {
    if (messages.length === 0 || loading) return;
    if (initialScrollRef.current === conversationId) return;
    initialScrollRef.current = conversationId;
    requestAnimationFrame(() => {
      const targetId = unreadDividerId;
      const target = targetId
        ? document.getElementById(`message-${targetId}`)
        : null;
      if (target) target.scrollIntoView({ block: "center" });
      else bottomRef.current?.scrollIntoView({ block: "end" });
      const container = scrollRef.current;
      const atBottom = container
        ? container.scrollHeight - container.scrollTop - container.clientHeight <
          160
        : true;
      nearBottomRef.current = atBottom;
      lastBottomMessageIdRef.current = atBottom
        ? (messages[messages.length - 1]?.id ?? null)
        : null;
      setNearBottom(atBottom);
      initialScrollCompleteRef.current = true;
    });
  }, [
    conversationId,
    loading,
    messages,
    unreadDividerId,
  ]);

  useEffect(() => {
    if (!initialScrollCompleteRef.current || !nearBottomRef.current) return;
    const container = scrollRef.current;
    if (!container) return;
    requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
      lastBottomMessageIdRef.current =
        messages[messages.length - 1]?.id ?? null;
    });
  }, [conversationId, messages]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!searchOpen || query.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      apiGet<{ items: MessageDTO[] }>(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages/search?q=${encodeURIComponent(query)}`,
      )
        .then((data) => {
          if (active) setSearchResults(data.items);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [conversationId, searchOpen, searchQuery]);

  async function loadOlder() {
    const cursor = history?.nextCursor;
    if (!cursor || loadingOlder) return;
    const container = scrollRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    setLoadingOlder(true);
    try {
      const data = await apiGet<{
        items: MessageDTO[];
        nextCursor: string | null;
      }>(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=50&cursor=${encodeURIComponent(cursor)}`,
      );
      const store = useChatStore.getState();
      store.setMessages(conversationId, data.items, "prepend");
      store.setHistoryMeta(conversationId, {
        nextCursor: data.nextCursor,
        hasMore: Boolean(data.nextCursor),
      });
      requestAnimationFrame(() => {
        if (container)
          container.scrollTop += container.scrollHeight - previousHeight;
      });
    } catch {
      // The visible history remains intact; the button can be retried.
    } finally {
      setLoadingOlder(false);
    }
  }

  function scrollToAndHighlight(messageId: string) {
    requestAnimationFrame(() => {
      const element = document.getElementById(`message-${messageId}`);
      if (!element) return;
      element.scrollIntoView({ block: "center", behavior: "smooth" });
      element.classList.add("ring-2", "ring-primary/50", "rounded-2xl");
      window.setTimeout(
        () =>
          element.classList.remove("ring-2", "ring-primary/50", "rounded-2xl"),
        1500,
      );
    });
  }

  function jumpToMessage(message: MessageDTO) {
    useChatStore.getState().upsertMessage(message);
    setSearchOpen(false);
    scrollToAndHighlight(message.id);
  }

  function jumpToMessageById(messageId: string) {
    const target = useChatStore
      .getState()
      .messages[conversationId]?.find((item) => item.id === messageId);
    if (!target) return;
    scrollToAndHighlight(target.id);
  }

  const typingNames = useMemo(
    () =>
      Object.values(typing ?? {})
        .filter((item) => item.userId !== viewerId && item.isTyping)
        .map((item) => item.name),
    [typing, viewerId],
  );

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const container = event.currentTarget;
    const atBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      160;
    nearBottomRef.current = atBottom;
    setNearBottom(atBottom);
    if (atBottom) {
      lastBottomMessageIdRef.current =
        messages[messages.length - 1]?.id ?? null;
    }
    if (container.scrollTop < 60 && history?.hasMore) void loadOlder();
  }

  function jumpToBottom() {
    const container = scrollRef.current;
    nearBottomRef.current = true;
    setNearBottom(true);
    lastBottomMessageIdRef.current =
      messages[messages.length - 1]?.id ?? null;
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }
  }

  const bottomAnchorIndex = lastBottomMessageIdRef.current
    ? messages.findIndex(
        (message) => message.id === lastBottomMessageIdRef.current,
      )
    : -1;
  const newIncomingCount =
    !nearBottom && bottomAnchorIndex >= 0
      ? messages
          .slice(bottomAnchorIndex + 1)
          .filter(
            (message) =>
              message.senderId !== viewerId && !message.id.startsWith("temp:"),
          ).length
      : 0;

  if (loading && !conversation) {
    const skeletonWidths = ["w-56", "w-72", "w-48", "w-64", "w-40", "w-60"];
    return (
      <div
        className="flex h-full flex-col gap-3 px-3 py-4 sm:px-6"
        aria-label="Loading conversation"
      >
        {skeletonWidths.map((width, index) => (
          <div
            key={index}
            className={cn(
              "flex",
              index % 2 === 0 ? "justify-start" : "justify-end",
            )}
          >
            <Skeleton className={cn("h-12 rounded-2xl", width)} />
          </div>
        ))}
      </div>
    );
  }

  if (!conversation) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="font-medium">{error ?? "Conversation unavailable"}</p>
        <Button
          variant="outline"
          className="mt-4"
          nativeButton={false}
          render={<Link href="/messages" />}
        >
          Back to messages
        </Button>
      </div>
    );
  }

  const avatar = conversationAvatar(conversation, viewerId);
  const directParticipant = conversation.isGroup
    ? null
    : otherParticipant(conversation, viewerId);
  const directPresence = directParticipant
    ? presence[directParticipant.userId]
    : undefined;
  const subtitle = typingNames.length
    ? `${typingNames.join(", ")} ${typingNames.length === 1 ? "is" : "are"} typing…`
    : conversation.isGroup
      ? `${conversation.participants.filter((item) => !item.leftAt).length} members`
      : directPresence?.online
        ? "Online"
        : directPresence?.lastSeenAt
          ? `Last seen ${new Date(directPresence.lastSeenAt).toLocaleString()}`
          : "Offline";

  return (
    <div className="bg-background relative flex h-full min-h-0 flex-col">
      <header className="border-border relative z-20 flex h-16 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={<Link href="/messages" />}
          aria-label="Back to messages"
          className="lg:hidden"
        >
          <ArrowLeft className="size-5" />
        </Button>
        <UserAvatar
          name={avatar.name}
          username={avatar.username}
          avatarUrl={avatar.avatarUrl}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">
            {conversationTitle(conversation, viewerId)}
          </h1>
          <p
            className={cn(
              "truncate text-xs",
              typingNames.length ? "text-primary" : "text-muted-foreground",
            )}
          >
            {subtitle}
          </p>
        </div>
        {directParticipant && (
          <>
            <Button
              variant="ghost"
              size="icon"
              disabled={callBusy}
              onClick={() =>
                startCall({
                  remoteUser: directParticipant.user,
                  type: "AUDIO",
                  conversationId,
                })
              }
              aria-label="Start audio call"
            >
              <Phone className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={callBusy}
              onClick={() =>
                startCall({
                  remoteUser: directParticipant.user,
                  type: "VIDEO",
                  conversationId,
                })
              }
              aria-label="Start video call"
            >
              <Video className="size-5" />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            setSearchOpen((value) => !value);
            setSearchResults([]);
            setSearchQuery("");
            setSearching(false);
          }}
          aria-label="Search messages"
        >
          <Search className="size-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setDetailsOpen(true)}
          aria-label="Conversation details"
        >
          <Info className="size-5" />
        </Button>

        {searchOpen && (
          <div className="border-border bg-popover absolute inset-x-0 top-full border-b p-3 shadow-md">
            <div className="mx-auto flex max-w-2xl gap-2">
              <Input
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setSearching(event.target.value.trim().length >= 2);
                }}
                placeholder="Search this conversation"
                aria-label="Search this conversation"
                autoFocus
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                <X className="size-4" />
              </Button>
            </div>
            {searchQuery.trim().length >= 2 && (
              <div className="border-border bg-background mx-auto mt-2 max-h-64 max-w-2xl overflow-y-auto rounded-lg border">
                {searching ? (
                  <p className="text-muted-foreground flex items-center justify-center gap-2 p-4 text-sm">
                    <Loader2 className="size-4 animate-spin" /> Searching
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="text-muted-foreground p-4 text-center text-sm">
                    No messages found.
                  </p>
                ) : (
                  searchResults.map((message) => {
                    const sender = conversation.participants.find(
                      (participant) => participant.userId === message.senderId,
                    )?.user;
                    return (
                      <button
                        key={message.id}
                        type="button"
                        onClick={() => jumpToMessage(message)}
                        className="border-border hover:bg-accent flex w-full items-start gap-3 border-b p-3 text-left last:border-0"
                      >
                        <UserAvatar
                          name={sender?.name ?? "User"}
                          avatarUrl={sender?.avatarUrl}
                          size="xs"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex justify-between gap-2 text-xs">
                            <span className="font-medium">
                              {sender?.name ?? "User"}
                            </span>
                            <span className="text-muted-foreground">
                              {shortTime(message.createdAt)}
                            </span>
                          </span>
                          <span className="text-muted-foreground line-clamp-2 text-xs">
                            {message.deletedForEveryone
                              ? "Deleted message"
                              : message.body ||
                                message.mediaName ||
                                "Attachment"}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {socketStatus !== "connected" && (
        <div className="bg-warning/15 text-warning flex items-center justify-center gap-2 px-3 py-1.5 text-xs">
          <WifiOff className="size-3.5" /> Messages will be queued until you are
          back online.
        </div>
      )}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
        onScroll={handleScroll}
      >
        <div className="mx-auto max-w-3xl">
          {history?.hasMore && (
            <div className="flex justify-center py-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void loadOlder()}
                disabled={loadingOlder}
              >
                {loadingOlder ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ChevronDown className="size-3.5 rotate-180" />
                )}
                Load earlier messages
              </Button>
            </div>
          )}
          {messages.length === 0 && !loading ? (
            <div className="text-muted-foreground flex h-full min-h-48 items-center justify-center text-center text-sm">
              No messages yet. Send a message to start the conversation.
            </div>
          ) : (
            <ul className="space-y-0.5">
              {messages.map((message, index) => {
                const previous = messages[index - 1];
                const next = messages[index + 1];
                const showDate =
                  !previous ||
                  chatDateLabel(previous.createdAt) !==
                    chatDateLabel(message.createdAt);
                // Group consecutive messages from the same sender within
                // 5 minutes (docs/08 §5.1): avatar, sender name and
                // timestamp render only on the last message of a group.
                const sameSenderAsPrevious =
                  message.type !== "SYSTEM" &&
                  previous?.type !== "SYSTEM" &&
                  previous?.senderId === message.senderId &&
                  new Date(message.createdAt).getTime() -
                    new Date(previous.createdAt).getTime() <=
                    5 * 60 * 1000 &&
                  chatDateLabel(previous.createdAt) ===
                    chatDateLabel(message.createdAt);
                const sameSenderAsNext =
                  message.type !== "SYSTEM" &&
                  next?.type !== "SYSTEM" &&
                  next?.senderId === message.senderId &&
                  new Date(next.createdAt).getTime() -
                    new Date(message.createdAt).getTime() <=
                    5 * 60 * 1000 &&
                  chatDateLabel(next.createdAt) ===
                    chatDateLabel(message.createdAt);
                const sender = conversation.participants.find(
                  (participant) => participant.userId === message.senderId,
                )?.user;
                return (
                  <Fragment key={message.id}>
                    {showDate && (
                      <div className="sticky top-1 z-10 flex justify-center py-3">
                        <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-[11px]">
                          {chatDateLabel(message.createdAt)}
                        </span>
                      </div>
                    )}
                    {unreadDividerId === message.id && (
                      <div className="flex justify-center py-2">
                        <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-[11px] font-medium">
                          Unread messages
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      message={message}
                      isOwn={message.senderId === viewerId}
                      isGroup={conversation.isGroup}
                      senderName={sender?.name ?? "User"}
                      senderUsername={sender?.username}
                      senderAvatarUrl={sender?.avatarUrl}
                      participants={conversation.participants.map(
                        (participant) => participant.user,
                      )}
                      onReply={setReplyTo}
                      onForward={setForwarding}
                      onRetry={(failedMessage) =>
                        void retryChatMessage(failedMessage)
                      }
                      onCallBack={
                        directParticipant
                          ? (type) =>
                              startCall({
                                remoteUser: directParticipant.user,
                                type,
                                conversationId,
                              })
                          : undefined
                      }
                      onQuoteClick={jumpToMessageById}
                      isFirstInGroup={!sameSenderAsPrevious}
                      isLastInGroup={!sameSenderAsNext}
                    />
                  </Fragment>
                );
              })}
            </ul>
          )}

          {typingNames.length > 0 && (
            <div className="text-muted-foreground flex items-center gap-2 py-2 text-xs">
              <span className="bg-muted flex gap-1 rounded-full px-3 py-2">
                <span className="typing-dot bg-muted-foreground size-1.5 rounded-full" />
                <span className="typing-dot bg-muted-foreground size-1.5 rounded-full" />
                <span className="typing-dot bg-muted-foreground size-1.5 rounded-full" />
              </span>
              {typingNames.join(", ")} typing
            </div>
          )}
          <div ref={bottomRef} className="h-px" />
        </div>
      </div>

      {!nearBottom && newIncomingCount > 0 && (
        <Button
          type="button"
          size="icon"
          className="absolute right-4 bottom-24 z-20 rounded-full shadow-lg"
          onClick={jumpToBottom}
          aria-label={`Jump to ${newIncomingCount} new ${
            newIncomingCount === 1 ? "message" : "messages"
          }`}
        >
          <ArrowDown className="size-4" />
          {newIncomingCount > 0 && (
            <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-semibold">
              {newIncomingCount > 99 ? "99+" : newIncomingCount}
            </span>
          )}
        </Button>
      )}

      <MessageComposer
        conversationId={conversationId}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSent={() => {
          nearBottomRef.current = true;
          setNearBottom(true);
          requestAnimationFrame(() => {
            bottomRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "end",
            });
            lastBottomMessageIdRef.current =
              useChatStore.getState().messages[conversationId]?.at(-1)?.id ??
              null;
          });
        }}
      />

      <ForwardDialog message={forwarding} onClose={() => setForwarding(null)} />
      <ChatDetailsPanel
        key={`${conversationId}-${detailsOpen}`}
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        conversation={conversation}
      />
    </div>
  );
}
