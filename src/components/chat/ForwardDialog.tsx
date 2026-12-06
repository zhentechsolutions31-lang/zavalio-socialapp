"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Check, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import {
  conversationAvatar,
  conversationTitle,
} from "@/src/components/chat/chat-utils";
import { useSocket } from "@/src/hooks/useSocket";
import { SOCKET_EVENTS } from "@/src/lib/constants";
import { useChatStore } from "@/src/store/useChatStore";
import type { MessageDTO } from "@/src/types";

interface ForwardDialogProps {
  message: MessageDTO | null;
  onClose: () => void;
}

export function ForwardDialog({ message, onClose }: ForwardDialogProps) {
  const { data: session } = useSession();
  const { emit } = useSocket();
  const conversations = useChatStore((state) => state.conversations);
  const [query, setQuery] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const viewerId = session?.user?.id ?? "";

  const targets = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter(
      (conversation) =>
        conversation.id !== message?.conversationId &&
        conversationTitle(conversation, viewerId).toLowerCase().includes(term),
    );
  }, [conversations, message?.conversationId, query, viewerId]);

  async function forward(conversationId: string) {
    if (!message || sendingId) return;
    setSendingId(conversationId);
    try {
      const response = await emit<{
        ok: boolean;
        message?: MessageDTO;
        error?: string;
      }>(SOCKET_EVENTS.MESSAGE_FORWARD, {
        messageId: message.id,
        toConversationId: conversationId,
        clientTempId: crypto.randomUUID(),
      });
      if (!response.ok || !response.message) {
        throw new Error(
          response.error === "BLOCKED"
            ? "You cannot message this chat."
            : "Could not forward message.",
        );
      }
      const store = useChatStore.getState();
      store.upsertMessage(response.message);
      store.updateConversationPreview({
        conversationId,
        lastMessage: response.message,
      });
      toast.success("Message forwarded");
      onClose();
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not forward message.",
      );
    } finally {
      setSendingId(null);
    }
  }

  return (
    <Dialog open={Boolean(message)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Forward message</DialogTitle>
          <DialogDescription>
            Choose a conversation to forward to.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search conversations"
            className="pl-9"
            aria-label="Search forwarding destinations"
          />
        </div>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {targets.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              No other conversations available.
            </p>
          ) : (
            targets.map((conversation) => {
              const avatar = conversationAvatar(conversation, viewerId);
              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => void forward(conversation.id)}
                  disabled={Boolean(sendingId)}
                  className="hover:bg-accent flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left disabled:opacity-50"
                >
                  <UserAvatar
                    name={avatar.name}
                    username={avatar.username}
                    avatarUrl={avatar.avatarUrl}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {conversationTitle(conversation, viewerId)}
                  </span>
                  {sendingId === conversation.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="text-muted-foreground size-4" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
