"use client";

import { create } from "zustand";
import type {
  ConversationDTO,
  MessageDTO,
  MessageReactionDTO,
  PresencePayload,
  SendableMessageType,
  SharedPostPreview,
  TypingUpdatePayload,
} from "@/src/types";

export interface QueuedMessage {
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
  queuedAt: number;
}

export interface HistoryMeta {
  nextCursor: string | null;
  loading: boolean;
  hasMore: boolean;
  firstUnreadMessageId: string | null;
  lastReadAt: string | null;
}

interface ChatState {
  conversations: ConversationDTO[];
  messages: Record<string, MessageDTO[]>;
  history: Record<string, HistoryMeta>;
  typing: Record<string, Record<string, TypingUpdatePayload>>;
  presence: Record<string, PresencePayload>;
  openChatId: string | null;
  queue: QueuedMessage[];

  setConversations: (
    items: ConversationDTO[],
    options?: { archived?: boolean },
  ) => void;
  upsertConversation: (conversation: ConversationDTO) => void;
  removeConversation: (conversationId: string) => void;
  updateConversationPreview: (update: {
    conversationId: string;
    lastMessage: MessageDTO | null;
    unreadCount?: number;
  }) => void;

  setHistoryMeta: (conversationId: string, meta: Partial<HistoryMeta>) => void;
  setMessages: (
    conversationId: string,
    items: MessageDTO[],
    mode?: "replace" | "prepend" | "merge",
  ) => void;
  upsertMessage: (message: MessageDTO) => void;
  updateMessage: (message: MessageDTO) => void;
  removeMessage: (conversationId: string, messageId: string) => void;
  applyReaction: (
    conversationId: string,
    messageId: string,
    reactions: MessageReactionDTO[],
  ) => void;
  applySeen: (
    conversationId: string,
    readerId: string,
    upToMessageId: string,
  ) => void;
  applyDelivered: (conversationId: string, messageIds: string[]) => void;

  setTyping: (payload: TypingUpdatePayload) => void;
  setPresence: (payload: PresencePayload) => void;
  setOpenChatId: (conversationId: string | null) => void;

  hydrateQueue: () => void;
  enqueue: (message: QueuedMessage) => void;
  removeQueued: (clientTempId: string) => void;
  clearQueue: () => void;
  reset: (clearPersistedQueue?: boolean) => void;
}

const QUEUE_KEY = "socialapp:offline-queue";

const DEFAULT_HISTORY_META: HistoryMeta = {
  nextCursor: null,
  loading: false,
  hasMore: false,
  firstUnreadMessageId: null,
  lastReadAt: null,
};

function sortMessages(messages: MessageDTO[]): MessageDTO[] {
  return [...messages].sort((a, b) => {
    const time =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return time || a.id.localeCompare(b.id);
  });
}

function dedupeMessages(messages: MessageDTO[]): MessageDTO[] {
  const sorted = sortMessages(messages);
  const byId = new Map<string, MessageDTO>();
  const serverByTemp = new Map<string, MessageDTO>();

  for (const message of sorted) {
    byId.set(message.id, message);
    if (message.clientTempId && !message.id.startsWith("temp:")) {
      serverByTemp.set(message.clientTempId, message);
    }
  }

  return sorted.filter((message) => {
    if (!byId.has(message.id)) return false;
    if (byId.get(message.id) !== message) return false;
    if (!message.clientTempId) return true;
    const serverMessage = serverByTemp.get(message.clientTempId);
    return !serverMessage || serverMessage.id === message.id;
  });
}

function persistQueue(queue: QueuedMessage[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Keep the in-memory queue when browser storage is unavailable.
  }
}

function loadQueue(): QueuedMessage[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(QUEUE_KEY) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is QueuedMessage =>
      Boolean(
        item &&
        typeof item === "object" &&
        typeof (item as QueuedMessage).conversationId === "string" &&
        typeof (item as QueuedMessage).clientTempId === "string",
      ),
    );
  } catch {
    return [];
  }
}

function mergeConversation(
  conversations: ConversationDTO[],
  conversation: ConversationDTO,
): ConversationDTO[] {
  const existing = conversations.find((item) => item.id === conversation.id);
  const merged = existing ? { ...existing, ...conversation } : conversation;
  return [
    merged,
    ...conversations.filter((item) => item.id !== conversation.id),
  ].sort((a, b) => {
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime || a.id.localeCompare(b.id);
  });
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  messages: {},
  history: {},
  typing: {},
  presence: {},
  openChatId: null,
  queue: [],

  setConversations: (items, options) =>
    set((state) => {
      if (options?.archived === undefined) {
        return { conversations: [...items] };
      }
      const preserved = state.conversations.filter((conversation) => {
        const archived = conversation.participants.some(
          (participant) => participant.isArchived,
        );
        return archived !== options.archived;
      });
      const incomingIds = new Set(items.map((item) => item.id));
      return {
        conversations: [
          ...preserved.filter((item) => !incomingIds.has(item.id)),
          ...items,
        ].sort((a, b) => {
          const aTime = a.lastMessageAt
            ? new Date(a.lastMessageAt).getTime()
            : 0;
          const bTime = b.lastMessageAt
            ? new Date(b.lastMessageAt).getTime()
            : 0;
          return bTime - aTime || a.id.localeCompare(b.id);
        }),
      };
    }),
  upsertConversation: (conversation) =>
    set((state) => ({
      conversations: mergeConversation(state.conversations, conversation),
    })),
  removeConversation: (conversationId) =>
    set((state) => {
      const messages = { ...state.messages };
      delete messages[conversationId];
      return {
        conversations: state.conversations.filter(
          (item) => item.id !== conversationId,
        ),
        messages,
        openChatId:
          state.openChatId === conversationId ? null : state.openChatId,
      };
    }),
  updateConversationPreview: ({ conversationId, lastMessage, unreadCount }) =>
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              lastMessage:
                lastMessage === null ? null : (lastMessage ?? conversation.lastMessage),
              lastMessageAt:
                lastMessage === null
                  ? null
                  : (lastMessage?.createdAt ?? conversation.lastMessageAt),
              unreadCount: unreadCount ?? conversation.unreadCount,
            }
          : conversation,
      ),
    })),

  setHistoryMeta: (conversationId, meta) =>
    set((state) => ({
      history: {
        ...state.history,
        [conversationId]: {
          ...DEFAULT_HISTORY_META,
          ...state.history[conversationId],
          ...meta,
        },
      },
    })),
  setMessages: (conversationId, items, mode = "replace") =>
    set((state) => {
      const existing = state.messages[conversationId] ?? [];
      const pending = existing.filter(
        (message) =>
          message.id.startsWith("temp:") ||
          message.deliveryStatus === "sending" ||
          message.deliveryStatus === "failed",
      );
      const next =
        mode === "prepend"
          ? [...items, ...existing]
          : mode === "merge"
            ? [...existing, ...items]
            : [...items, ...pending];
      return {
        messages: {
          ...state.messages,
          [conversationId]: dedupeMessages(next),
        },
      };
    }),
  upsertMessage: (message) =>
    set((state) => {
      const existing = state.messages[message.conversationId] ?? [];
      const matched = existing.find(
        (item) =>
          item.id === message.id ||
          (message.clientTempId && item.clientTempId === message.clientTempId),
      );
      const next = matched
        ? existing.map((item) =>
            item.id === matched.id
              ? {
                  ...message,
                  deliveryStatus: message.deliveryStatus ?? "sent",
                }
              : item,
          )
        : [
            ...existing,
            { ...message, deliveryStatus: message.deliveryStatus ?? "sent" },
          ];
      return {
        messages: {
          ...state.messages,
          [message.conversationId]: dedupeMessages(next),
        },
      };
    }),
  updateMessage: (message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [message.conversationId]: sortMessages(
          (state.messages[message.conversationId] ?? []).map((item) =>
            item.id === message.id ? { ...item, ...message } : item,
          ),
        ),
      },
    })),
  removeMessage: (conversationId, messageId) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: (state.messages[conversationId] ?? []).filter(
          (message) => message.id !== messageId,
        ),
      },
    })),
  applyReaction: (conversationId, messageId, reactions) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: (state.messages[conversationId] ?? []).map(
          (message) =>
            message.id === messageId ? { ...message, reactions } : message,
        ),
      },
    })),
  applySeen: (conversationId, readerId, upToMessageId) =>
    set((state) => {
      const messages = state.messages[conversationId] ?? [];
      const targetIndex = messages.findIndex(
        (message) => message.id === upToMessageId,
      );
      if (targetIndex < 0) return state;
      return {
        messages: {
          ...state.messages,
          [conversationId]: messages.map((message, index) =>
            index <= targetIndex &&
            message.deliveryStatus &&
            message.deliveryStatus !== "sending" &&
            message.deliveryStatus !== "failed"
              ? {
                  ...message,
                  seenBy: [...new Set([...message.seenBy, readerId])],
                  deliveryStatus: "seen",
                }
              : message,
          ),
        },
      };
    }),
  applyDelivered: (conversationId, messageIds) =>
    set((state) => {
      const ids = new Set(messageIds);
      return {
        messages: {
          ...state.messages,
          [conversationId]: (state.messages[conversationId] ?? []).map(
            (message) =>
              ids.has(message.id) && message.deliveryStatus !== "seen"
                ? {
                    ...message,
                    deliveryStatus: "delivered",
                  }
                : message,
          ),
        },
      };
    }),

  setTyping: (payload) =>
    set((state) => {
      const conversation = { ...(state.typing[payload.conversationId] ?? {}) };
      if (payload.isTyping) {
        conversation[payload.userId] = payload;
      } else {
        delete conversation[payload.userId];
      }
      return {
        typing: {
          ...state.typing,
          [payload.conversationId]: conversation,
        },
      };
    }),
  setPresence: (payload) =>
    set((state) => ({
      presence: { ...state.presence, [payload.userId]: payload },
    })),
  setOpenChatId: (openChatId) => set({ openChatId }),

  hydrateQueue: () => set({ queue: loadQueue() }),
  enqueue: (message) => {
    const queue = get().queue.some(
      (item) => item.clientTempId === message.clientTempId,
    )
      ? get().queue
      : [...get().queue, message];
    persistQueue(queue);
    set({ queue });
  },
  removeQueued: (clientTempId) => {
    const queue = get().queue.filter(
      (item) => item.clientTempId !== clientTempId,
    );
    persistQueue(queue);
    set({ queue });
  },
  clearQueue: () => {
    persistQueue([]);
    set({ queue: [] });
  },
  reset: (clearPersistedQueue = false) => {
    if (clearPersistedQueue) persistQueue([]);
    set({
      conversations: [],
      messages: {},
      history: {},
      typing: {},
      presence: {},
      openChatId: null,
      queue: clearPersistedQueue ? [] : get().queue,
    });
  },
}));
