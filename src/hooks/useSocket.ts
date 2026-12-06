"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { type Socket } from "socket.io-client";
import { toast } from "sonner";
import { disconnectSocket, getSocket, getSocketSync } from "@/src/lib/socket";
import { SOCKET_EVENTS } from "@/src/lib/constants";
const {
  CHATLIST_REFRESH,
  CHATLIST_UPDATE,
  CONVERSATION_REMOVED,
  CONVERSATION_UPDATED,
  MESSAGE_ACK_DELIVERED,
  MESSAGE_DELETED_FOR_ME,
  MESSAGE_DELIVERED,
  MESSAGE_NEW,
  MESSAGE_REACTION,
  MESSAGE_SEEN,
  MESSAGE_SEND,
  MESSAGE_UPDATED,
  NOTIFICATION_COUNT,
  NOTIFICATION_NEW,
  PRESENCE_UPDATE,
  TYPING_UPDATE,
} = SOCKET_EVENTS;
import { useChatStore, type QueuedMessage } from "@/src/store/useChatStore";
import { useUIStore } from "@/src/store/useUIStore";
import type {
  ConversationDTO,
  MessageDTO,
  MessageDeliveryStatus,
  MessageReactionDTO,
  MessageSeenPayload,
  NotificationDTO,
  PresencePayload,
  SharedPostPreview,
  SendableMessageType,
  SessionUser,
  TypingUpdatePayload,
} from "@/src/types";

export type SocketStatus =
  "connecting" | "connected" | "disconnected" | "error";

export interface SendMessageInput {
  conversationId: string;
  clientTempId: string;
  type: SendableMessageType;
  body?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaDuration?: number;
  replyToId?: string;
  sharedPostId?: string;
  sharedPostPreview?: SharedPostPreview;
}

interface SendAck {
  ok: boolean;
  message?: MessageDTO;
  error?: string;
}

export interface SendMessageResult {
  status: "sent" | "queued" | "failed";
  message: MessageDTO;
  error?: string;
}

const statusListeners = new Set<(status: SocketStatus) => void>();
const socketListeners = new Set<(socket: Socket | null) => void>();
let lifecycleStatus: SocketStatus = "disconnected";
let lifecycleSocket: Socket | null = null;
let lifecycleUserId: string | null = null;
let lifecycleUser: SessionUser | null = null;
let lifecyclePromise: Promise<Socket | null> | null = null;
let flushingQueue = false;
let listRefreshTimer: ReturnType<typeof setTimeout> | null = null;
const boundSocket = new Set<Socket>();

function publishStatus(status: SocketStatus): void {
  lifecycleStatus = status;
  statusListeners.forEach((listener) => listener(status));
}

function publishSocket(socket: Socket | null): void {
  lifecycleSocket = socket;
  socketListeners.forEach((listener) => listener(socket));
}

function optimisticMessage(
  input: SendMessageInput,
  user: SessionUser,
): MessageDTO {
  const state = useChatStore.getState();
  const reply = input.replyToId
    ? Object.values(state.messages)
        .flat()
        .find((message) => message.id === input.replyToId)
    : undefined;
  const conversation = state.conversations.find(
    (item) => item.id === input.conversationId,
  );
  const replySender = reply
    ? conversation?.participants.find(
        (participant) => participant.userId === reply.senderId,
      )?.user
    : undefined;
  const activeShare = useUIStore.getState().sharePost;
  const sharedPost =
    input.sharedPostPreview ??
    (activeShare?.id === input.sharedPostId ? activeShare : null);

  return {
    id: `temp:${input.clientTempId}`,
    conversationId: input.conversationId,
    senderId: user.id,
    type: input.type,
    body: input.body ?? null,
    mediaUrl: input.mediaUrl ?? null,
    mediaName: input.mediaName ?? null,
    mediaSize: input.mediaSize ?? null,
    mediaDuration: input.mediaDuration ?? null,
    replyTo: reply
      ? {
          id: reply.id,
          body: reply.body,
          senderName:
            reply.senderId === user.id
              ? "You"
              : (replySender?.name ?? "Message"),
        }
      : null,
    forwardedFrom: null,
    sharedPost: input.type === "POST_SHARE" ? sharedPost : null,
    reactions: [],
    seenBy: [],
    deliveredTo: [],
    isEdited: false,
    deletedForEveryone: false,
    clientTempId: input.clientTempId,
    createdAt: new Date().toISOString(),
    editedAt: null,
    deliveryStatus: "sending",
  };
}

function queuePayload(input: SendMessageInput): QueuedMessage {
  return { ...input, queuedAt: Date.now() };
}

function restoreQueuedMessages(user: SessionUser): void {
  const store = useChatStore.getState();
  store.hydrateQueue();
  store.queue.forEach((queued) => {
    const message = {
      ...optimisticMessage(queued, user),
      createdAt: new Date(queued.queuedAt).toISOString(),
      deliveryStatus: "failed" as const,
    };
    store.upsertMessage(message);
    store.updateConversationPreview({
      conversationId: queued.conversationId,
      lastMessage: message,
    });
  });
}

function setDeliveryStatus(
  message: MessageDTO,
  deliveryStatus: MessageDeliveryStatus,
): MessageDTO {
  const updated = { ...message, deliveryStatus };
  useChatStore.getState().updateMessage(updated);
  return updated;
}

function setQueuedDeliveryStatus(
  clientTempId: string,
  deliveryStatus: MessageDeliveryStatus,
): void {
  for (const messages of Object.values(useChatStore.getState().messages)) {
    const message = messages.find((item) => item.clientTempId === clientTempId);
    if (message) {
      setDeliveryStatus(message, deliveryStatus);
      return;
    }
  }
}

function scheduleQueueRetry(): void {
  setTimeout(() => void flushQueue(), 5_000);
}

function requestSend(
  socket: Socket,
  input: SendMessageInput,
): Promise<SendAck> {
  const payload = { ...input };
  delete payload.sharedPostPreview;
  return new Promise((resolve, reject) => {
    socket
      .timeout(10_000)
      .emit(MESSAGE_SEND, payload, (error: Error | null, response: SendAck) => {
        if (error) reject(error);
        else resolve(response);
      });
  });
}

function isPermanentError(error: string | undefined): boolean {
  return ["NOT_A_MEMBER", "BLOCKED", "VALIDATION"].includes(error ?? "");
}

async function refreshConversations(): Promise<void> {
  try {
    const response = await fetch("/api/conversations", {
      credentials: "include",
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { items: ConversationDTO[] };
    useChatStore.getState().setConversations(data.items, { archived: false });
    void queryPresence();
  } catch {
    // The socket remains usable; a later reconnect or chat-list event retries.
  }
}

async function syncCachedMessages(conversationId: string): Promise<void> {
  const cachedIds = (useChatStore.getState().messages[conversationId] ?? [])
    .filter((message) => !message.id.startsWith("temp:"))
    .map((message) => message.id);

  for (let offset = 0; offset < cachedIds.length; offset += 100) {
    const batch = cachedIds.slice(offset, offset + 100);
    const query = new URLSearchParams();
    batch.forEach((id) => query.append("id", id));
    const response = await fetch(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
      { credentials: "include", cache: "no-store" },
    );
    if (!response.ok) return;
    const data = (await response.json()) as { items: MessageDTO[] };
    const returnedIds = new Set(data.items.map((message) => message.id));
    const store = useChatStore.getState();
    data.items.forEach((message) => store.upsertMessage(message));
    batch.forEach((id) => {
      if (!returnedIds.has(id)) store.removeMessage(conversationId, id);
    });
  }
}

async function refreshOpenChat(): Promise<void> {
  const conversationId = useChatStore.getState().openChatId;
  if (!conversationId) return;
  try {
    await syncCachedMessages(conversationId);
    const loaded = useChatStore.getState().messages[conversationId] ?? [];
    let afterId: string | null | undefined = [...loaded]
      .reverse()
      .find((message) => !message.id.startsWith("temp:"))?.id;
    do {
      const query = new URLSearchParams({ limit: "50" });
      if (afterId) query.set("afterId", afterId);
      const response = await fetch(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
        { credentials: "include", cache: "no-store" },
      );
      if (response.status === 404 && afterId) {
        afterId = undefined;
        continue;
      }
      if (!response.ok) return;
      const data = (await response.json()) as {
        items: MessageDTO[];
        nextCursor: string | null;
        nextAfterId: string | null;
        firstUnreadMessageId: string | null;
        lastReadAt: string | null;
      };
      const store = useChatStore.getState();
      store.setMessages(
        conversationId,
        data.items,
        afterId ? "merge" : "replace",
      );
      store.setHistoryMeta(conversationId, {
        nextCursor: data.nextCursor,
        hasMore: Boolean(data.nextCursor),
        firstUnreadMessageId: data.firstUnreadMessageId,
        lastReadAt: data.lastReadAt,
      });
      afterId = data.nextAfterId;
    } while (afterId);
  } catch {
    // The chat window keeps its cached history and reports its own fetch errors.
  }
}

function scheduleConversationRefresh(): void {
  if (listRefreshTimer) return;
  listRefreshTimer = setTimeout(() => {
    listRefreshTimer = null;
    void refreshConversations();
  }, 250);
}

function queryPresence(): void {
  const socket = lifecycleSocket;
  if (!socket?.connected) return;
  const userIds = [
    ...new Set(
      useChatStore
        .getState()
        .conversations.flatMap((conversation) =>
          conversation.participants
            .filter((participant) => !participant.leftAt)
            .map((participant) => participant.userId),
        ),
    ),
  ].slice(0, 100);
  if (userIds.length === 0) return;
  socket.emit(
    "presence:query",
    { userIds },
    (
      result:
        | Record<
            string,
            { online: boolean; lastSeenAt: string | null }
          >
        | undefined,
    ) => {
      if (!result || typeof result !== "object") return;
      Object.entries(result).forEach(([userId, presence]) => {
        if (
          userId &&
          presence &&
          typeof presence.online === "boolean"
        ) {
          useChatStore.getState().setPresence({ userId, ...presence });
        }
      });
    },
  );
}

function acknowledgeIncoming(message: MessageDTO): void {
  const socket = lifecycleSocket;
  if (!socket?.connected || message.senderId === lifecycleUserId) return;
  socket.emit(MESSAGE_ACK_DELIVERED, {
    conversationId: message.conversationId,
    messageIds: [message.id],
  });
}

function conversationForReaction(messageId: string): string | null {
  for (const [conversationId, messages] of Object.entries(
    useChatStore.getState().messages,
  )) {
    if (messages.some((message) => message.id === messageId))
      return conversationId;
  }
  return null;
}

async function flushQueue(): Promise<void> {
  if (flushingQueue) return;
  const socket = lifecycleSocket;
  if (!socket?.connected) return;
  flushingQueue = true;
  try {
    while (lifecycleSocket === socket && socket.connected) {
      const queued = useChatStore.getState().queue[0];
      if (!queued) break;
      setQueuedDeliveryStatus(queued.clientTempId, "sending");
      try {
        const response = await requestSend(socket, queued);
        if (!response.ok || !response.message) {
          setQueuedDeliveryStatus(queued.clientTempId, "failed");
          if (isPermanentError(response.error)) {
            useChatStore.getState().removeQueued(queued.clientTempId);
          } else {
            scheduleQueueRetry();
          }
          break;
        }
        useChatStore.getState().upsertMessage(response.message);
        useChatStore.getState().updateConversationPreview({
          conversationId: queued.conversationId,
          lastMessage: response.message,
        });
        useChatStore.getState().removeQueued(queued.clientTempId);
      } catch {
        setQueuedDeliveryStatus(queued.clientTempId, "failed");
        break;
      }
    }
  } finally {
    flushingQueue = false;
  }
}

function detachSocket(socket: Socket | null): void {
  if (!socket || !boundSocket.has(socket)) return;
  const handlers = socketHandlers.get(socket);
  if (handlers) {
    handlers.forEach((handler, event) => socket.off(event, handler));
    socketHandlers.delete(socket);
  }
  boundSocket.delete(socket);
}

const socketHandlers = new Map<
  Socket,
  Map<string, (...args: unknown[]) => void>
>();

function attachSocket(socket: Socket): void {
  if (boundSocket.has(socket)) return;
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const on = <T>(event: string, handler: (payload: T) => void) => {
    const listener = (payload: T) => handler(payload);
    handlers.set(event, listener as (...args: unknown[]) => void);
    socket.on(event, listener);
  };

  on("connect", () => {
    publishStatus("connected");
    void refreshConversations();
    void refreshOpenChat();
    void flushQueue();
    socket.emit("notification:sync");
    queryPresence();
    const openChatId = useChatStore.getState().openChatId;
    if (openChatId) socket.emit("chat:open", { conversationId: openChatId });
  });
  on("disconnect", () => publishStatus("disconnected"));
  on("connect_error", () => publishStatus("error"));

  on<MessageDTO>(MESSAGE_NEW, (message) => {
    if (!message || typeof message.id !== "string") return;
    useChatStore.getState().upsertMessage(message);
    useChatStore.getState().updateConversationPreview({
      conversationId: message.conversationId,
      lastMessage: message,
    });
    acknowledgeIncoming(message);
    scheduleConversationRefresh();
  });
  on<MessageDTO>(MESSAGE_UPDATED, (message) => {
    if (!message || typeof message.id !== "string") return;
    useChatStore.getState().upsertMessage(message);
    scheduleConversationRefresh();
  });
  on<{ messageId: string; reactions: MessageReactionDTO[] }>(
    MESSAGE_REACTION,
    ({ messageId, reactions }) => {
      const conversationId = conversationForReaction(messageId);
      if (conversationId) {
        useChatStore
          .getState()
          .applyReaction(conversationId, messageId, reactions);
      }
    },
  );
  on<MessageSeenPayload>(MESSAGE_SEEN, (payload) => {
    useChatStore
      .getState()
      .applySeen(payload.conversationId, payload.userId, payload.upToMessageId);
  });
  on<{ conversationId: string; messageIds: string[] }>(
    MESSAGE_DELIVERED,
    ({ conversationId, messageIds }) => {
      useChatStore.getState().applyDelivered(conversationId, messageIds);
    },
  );
  on<{ messageId: string; conversationId: string }>(
    MESSAGE_DELETED_FOR_ME,
    ({ messageId, conversationId }) => {
      useChatStore.getState().removeMessage(conversationId, messageId);
    },
  );
  on<TypingUpdatePayload>(TYPING_UPDATE, (payload) => {
    if (payload && typeof payload.conversationId === "string") {
      useChatStore.getState().setTyping(payload);
    }
  });
  on<PresencePayload>(PRESENCE_UPDATE, (payload) => {
    if (payload && typeof payload.userId === "string") {
      useChatStore.getState().setPresence(payload);
    }
  });
  on<{
    conversationId: string;
    lastMessage: MessageDTO | null;
    unreadCount?: number;
  }>(CHATLIST_UPDATE, (payload) => {
    if (!payload || typeof payload.conversationId !== "string") return;
    useChatStore.getState().updateConversationPreview(payload);
    scheduleConversationRefresh();
  });
  on(CHATLIST_REFRESH, () => scheduleConversationRefresh());
  on<ConversationDTO>(CONVERSATION_UPDATED, (conversation) => {
    if (!conversation || typeof conversation.id !== "string") return;
    useChatStore.getState().upsertConversation(conversation);
    queryPresence();
  });
  on<{ conversationId: string }>(CONVERSATION_REMOVED, ({ conversationId }) => {
    useChatStore.getState().removeConversation(conversationId);
  });
  on<{ count: number }>(NOTIFICATION_COUNT, ({ count }) => {
    if (Number.isFinite(count))
      useUIStore.getState().setNotificationCount(count);
  });
  on<NotificationDTO>(NOTIFICATION_NEW, (notification) => {
    if (!notification || typeof notification.id !== "string") return;
    const conversationId = notification.conversationId;
    toast.info(notification.message || "New notification", {
      description: notification.actor.name,
      ...(conversationId
        ? {
            action: {
              label: "Open",
              onClick: () =>
                window.location.assign(
                  `/messages/${encodeURIComponent(conversationId)}`,
                ),
            },
          }
        : {}),
    });
  });

  socketHandlers.set(socket, handlers);
  boundSocket.add(socket);
}

function stopChatLifecycle(clearPersistedQueue = false): void {
  lifecycleUserId = null;
  lifecycleUser = null;
  lifecyclePromise = null;
  detachSocket(lifecycleSocket);
  lifecycleSocket = null;
  publishSocket(null);
  publishStatus("disconnected");
  disconnectSocket();
  useChatStore.getState().reset(clearPersistedQueue);
  useUIStore.getState().setNotificationCount(0);
  if (listRefreshTimer) clearTimeout(listRefreshTimer);
  listRefreshTimer = null;
}

async function startChatLifecycle(user: SessionUser): Promise<Socket | null> {
  if (lifecycleUserId === user.id) {
    return lifecyclePromise ?? lifecycleSocket;
  }
  stopChatLifecycle();
  lifecycleUserId = user.id;
  lifecycleUser = user;
  restoreQueuedMessages(user);
  publishStatus("connecting");

  lifecyclePromise = (async () => {
    try {
      const socket = await getSocket();
      if (lifecycleUserId !== user.id) return null;
      attachSocket(socket);
      lifecycleSocket = socket;
      publishSocket(socket);
      if (socket.connected) {
        publishStatus("connected");
        void refreshConversations();
        void refreshOpenChat();
        void flushQueue();
        socket.emit("notification:sync");
        const openChatId = useChatStore.getState().openChatId;
        if (openChatId)
          socket.emit("chat:open", { conversationId: openChatId });
      }
      return socket;
    } catch {
      if (lifecycleUserId === user.id) {
        lifecycleUserId = null;
        lifecycleUser = null;
        lifecyclePromise = null;
        publishStatus("error");
      }
      return null;
    }
  })();

  return lifecyclePromise;
}

export function useSocket() {
  const { data: session, status: sessionStatus } = useSession();
  const [socketStatus, setSocketStatus] =
    useState<SocketStatus>(lifecycleStatus);
  const [socket, setSocket] = useState<Socket | null>(lifecycleSocket);
  const userId = session?.user?.id;

  useEffect(() => {
    const updateStatus = (status: SocketStatus) => setSocketStatus(status);
    const updateSocket = (nextSocket: Socket | null) => setSocket(nextSocket);
    statusListeners.add(updateStatus);
    socketListeners.add(updateSocket);
    return () => {
      statusListeners.delete(updateStatus);
      socketListeners.delete(updateSocket);
    };
  }, []);

  useEffect(() => {
    if (sessionStatus === "authenticated" && userId) {
      void startChatLifecycle(session.user as SessionUser);
    } else if (sessionStatus === "unauthenticated") {
      stopChatLifecycle(true);
    }
  }, [sessionStatus, userId, session?.user]);

  const emit = useCallback(
    <T>(event: string, payload: unknown): Promise<T> =>
      new Promise((resolve, reject) => {
        const activeSocket = socket ?? getSocketSync();
        if (!activeSocket?.connected) {
          reject(new Error("SOCKET_OFFLINE"));
          return;
        }
        activeSocket
          .timeout(10_000)
          .emit(event, payload, (error: Error | null, response: T) => {
            if (error) reject(error);
            else resolve(response);
          });
      }),
    [socket],
  );

  return {
    socket: sessionStatus === "authenticated" ? socket : null,
    socketStatus:
      sessionStatus === "authenticated" ? socketStatus : "disconnected",
    emit,
  };
}

export async function sendChatMessage(
  input: SendMessageInput,
  existing?: MessageDTO,
): Promise<SendMessageResult> {
  if (!lifecycleUser) throw new Error("UNAUTHENTICATED");
  const message = existing
    ? { ...existing, deliveryStatus: "sending" as const }
    : optimisticMessage(input, lifecycleUser);
  const store = useChatStore.getState();
  store.upsertMessage(message);
  store.updateConversationPreview({
    conversationId: input.conversationId,
    lastMessage: message,
  });

  const socket = lifecycleSocket;
  if (!socket?.connected) {
    const failedMessage = setDeliveryStatus(message, "failed");
    store.enqueue(queuePayload(input));
    return { status: "queued", message: failedMessage, error: "NETWORK" };
  }

  try {
    const response = await requestSend(socket, input);
    if (response.ok && response.message) {
      store.upsertMessage(response.message);
      store.updateConversationPreview({
        conversationId: input.conversationId,
        lastMessage: response.message,
      });
      return { status: "sent", message: response.message };
    }
    const failedMessage = setDeliveryStatus(message, "failed");
    if (isPermanentError(response.error)) {
      store.removeQueued(input.clientTempId);
      return { status: "failed", message: failedMessage, error: response.error };
    }
    store.enqueue(queuePayload(input));
    scheduleQueueRetry();
    return { status: "queued", message: failedMessage, error: response.error };
  } catch {
    const failedMessage = setDeliveryStatus(message, "failed");
    store.enqueue(queuePayload(input));
    return { status: "queued", message: failedMessage, error: "NETWORK" };
  }
}

export async function retryChatMessage(
  message: MessageDTO,
): Promise<SendMessageResult> {  if (!message.clientTempId) {
    return { status: "failed", message, error: "VALIDATION" };
  }
  const input: SendMessageInput = {
    conversationId: message.conversationId,
    clientTempId: message.clientTempId,
    type: message.type as SendableMessageType,
    body: message.body ?? undefined,
    mediaUrl: message.mediaUrl ?? undefined,
    mediaName: message.mediaName ?? undefined,
    mediaSize: message.mediaSize ?? undefined,
    mediaDuration: message.mediaDuration ?? undefined,
    replyToId: message.replyTo?.id,
    sharedPostId: message.sharedPost?.id ?? undefined,
    sharedPostPreview: message.sharedPost ?? undefined,
  };
  return sendChatMessage(input, message);
}

export function cancelChatMessage(message: MessageDTO): void {
  if (!message.clientTempId) return;
  const store = useChatStore.getState();
  store.removeQueued(message.clientTempId);
  store.removeMessage(message.conversationId, message.id);
}
