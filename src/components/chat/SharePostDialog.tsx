"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Button } from "@/src/components/ui/button";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import {
  conversationAvatar,
  conversationTitle,
} from "@/src/components/chat/chat-utils";
import { sendChatMessage } from "@/src/hooks/useSocket";
import { apiGet } from "@/src/lib/api";
import { useUIStore } from "@/src/store/useUIStore";
import type { ConversationDTO } from "@/src/types";

export function SharePostDialog() {
  const sharePost = useUIStore((state) => state.sharePost);
  const setSharePost = useUIStore((state) => state.setSharePost);
  const { data: session } = useSession();
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const viewerId = session?.user?.id ?? "";

  function handleClose() {
    setSelectedId(null);
    setNote("");
    setSending(false);
    setSharePost(null);
  }

  useEffect(() => {
    if (!sharePost) return;
    let active = true;
    apiGet<{ items: ConversationDTO[] }>("/api/conversations")
      .then((data) => {
        if (active) setConversations(data.items);
      })
      .catch(() => {
        if (active) setConversations([]);
      });
    return () => {
      active = false;
    };
  }, [sharePost]);

  async function share() {
    if (!sharePost || !selectedId || sending) return;
    setSending(true);
    try {
      const result = await sendChatMessage({
        conversationId: selectedId,
        clientTempId: crypto.randomUUID(),
        type: "POST_SHARE",
        body: note.trim() || undefined,
        sharedPostId: sharePost.id,
        sharedPostPreview: sharePost,
      });
      if (result.status === "failed") {
        throw new Error("This post could not be shared.");
      }
      handleClose();
      toast.success(
        result.status === "queued" ? "Post queued for sending" : "Post shared",
      );
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not share post.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog
      open={Boolean(sharePost)}
      onOpenChange={(open) => !open && handleClose()}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share post</DialogTitle>
          <DialogDescription>
            Send this post to a conversation.
          </DialogDescription>
        </DialogHeader>

        {sharePost && (
          <div className="border-border flex items-center gap-3 rounded-lg border p-3">
            {sharePost.thumbnailUrl ? (
              <div className="bg-muted relative size-14 shrink-0 overflow-hidden rounded-md">
                <Image
                  src={sharePost.thumbnailUrl}
                  alt="Shared post preview"
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {sharePost.author.name}
              </p>
              <p className="text-muted-foreground line-clamp-2 text-xs">
                {sharePost.caption || "Shared post"}
              </p>
            </div>
          </div>
        )}

        <div className="max-h-64 space-y-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Start a conversation before sharing a post.
            </p>
          ) : (
            conversations.map((conversation) => {
              const avatar = conversationAvatar(conversation, viewerId);
              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => setSelectedId(conversation.id)}
                  className={`hover:bg-accent flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
                    selectedId === conversation.id ? "bg-accent" : ""
                  }`}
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
                </button>
              );
            })
          )}
        </div>

        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Add a message (optional)"
          maxLength={5000}
          rows={2}
          aria-label="Message to send with post"
        />
        <Button
          className="w-full"
          onClick={() => void share()}
          disabled={!selectedId || sending}
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          Send
        </Button>
      </DialogContent>
    </Dialog>
  );
}
