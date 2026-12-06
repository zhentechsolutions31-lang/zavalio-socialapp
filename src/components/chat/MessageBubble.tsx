"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock3,
  Copy,
  CornerUpLeft,
  Download,
  Forward,
  MoreHorizontal,
  Pencil,
  Phone,
  SmilePlus,
  Trash2,
  Video,
  X,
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
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import {
  canDeleteForEveryone,
  canEditMessage,
  formatBytes,
} from "@/src/components/chat/chat-utils";
import { useSocket } from "@/src/hooks/useSocket";
import { SOCKET_EVENTS } from "@/src/lib/constants";
import { useChatStore } from "@/src/store/useChatStore";
import { callLogLabel, parseCallLog } from "@/src/lib/call-utils";
import { cn, shortTime } from "@/src/lib/utils";
import type { CallType, MessageDTO } from "@/src/types";

interface MessageBubbleProps {
  message: MessageDTO;
  isOwn: boolean;
  isGroup: boolean;
  senderName: string;
  senderUsername?: string;
  senderAvatarUrl?: string | null;
  onReply: (message: MessageDTO) => void;
  onForward: (message: MessageDTO) => void;
  onRetry: (message: MessageDTO) => void;
  onCallBack?: (type: CallType) => void;
}

const REACTIONS = ["like", "love", "haha", "wow", "sad"];

function CallLogBody({
  body,
  outgoing,
  onCallBack,
}: {
  body: string | null;
  outgoing: boolean;
  onCallBack?: (type: CallType) => void;
}) {
  const data = parseCallLog(body);
  if (!data) return <p className="text-sm">{body || "Call"}</p>;
  const { text, missed } = callLogLabel(data, outgoing);
  const Icon = data.callType === "VIDEO" ? Video : Phone;
  const inner = (
    <span className={cn("flex items-center gap-2 text-sm", missed && "text-red-500")}>
      <Icon className="size-4 shrink-0" />
      <span>{text}</span>
    </span>
  );
  if (!onCallBack) return inner;
  return (
    <button
      type="button"
      onClick={() => onCallBack(data.callType)}
      className="-m-1 block rounded-lg p-1 text-left hover:bg-black/5 dark:hover:bg-white/10"
      aria-label={`Call again: ${text}`}
    >
      {inner}
    </button>
  );
}

export function MessageBubble({
  message,
  isOwn,
  isGroup,
  senderName,
  senderUsername,
  senderAvatarUrl,
  onReply,
  onForward,
  onRetry,
  onCallBack,
}: MessageBubbleProps) {
  const { emit } = useSocket();
  const { data: session } = useSession();
  const viewerId = session?.user?.id ?? "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body ?? "");
  const [saving, setSaving] = useState(false);
  const [showReactions, setShowReactions] = useState(false);

  async function saveEdit() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    try {
      const response = await emit<{ ok: boolean; error?: string }>(
        SOCKET_EVENTS.MESSAGE_EDIT,
        { messageId: message.id, body: draft.trim() },
      );
      if (!response.ok) throw new Error("Could not edit message.");
      setEditing(false);
    } catch {
      toast.error("Could not edit message.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(scope: "me" | "everyone") {
    try {
      const response = await emit<{ ok: boolean; error?: string }>(
        SOCKET_EVENTS.MESSAGE_DELETE,
        { messageId: message.id, scope },
      );
      if (!response.ok) throw new Error("Could not delete message.");
      if (scope === "me") {
        useChatStore
          .getState()
          .removeMessage(message.conversationId, message.id);
      }
      toast.success(scope === "me" ? "Message removed" : "Message deleted");
    } catch {
      toast.error("Could not delete message.");
    }
  }

  async function react(reaction: string) {
    setShowReactions(false);
    try {
      await emit<{ ok: boolean }>(SOCKET_EVENTS.MESSAGE_REACT, {
        messageId: message.id,
        emoji: reaction,
      });
    } catch {
      toast.error("Could not add reaction.");
    }
  }

  async function copyText() {
    if (!message.body) return;
    try {
      await navigator.clipboard.writeText(message.body);
      toast.success("Message copied");
    } catch {
      toast.error("Could not copy message.");
    }
  }

  if (message.type === "SYSTEM") {
    return (
      <li className="flex justify-center py-2">
        <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-center text-[11px]">
          {message.body || "Conversation updated"}
        </span>
      </li>
    );
  }

  const failed = message.deliveryStatus === "failed";
  const sending = message.deliveryStatus === "sending";

  return (
    <li
      id={`message-${message.id}`}
      className={cn(
        "group flex gap-2 py-1",
        isOwn ? "justify-end" : "justify-start",
      )}
    >
      {!isOwn && isGroup && (
        <UserAvatar
          name={senderName}
          username={senderUsername}
          avatarUrl={senderAvatarUrl}
          size="xs"
          className="mt-5"
        />
      )}
      <div
        className={cn(
          "relative max-w-[85%] sm:max-w-[72%]",
          isOwn && "items-end",
        )}
      >
        <div
          className={cn(
            "relative rounded-2xl border px-3 py-2 shadow-sm",
            isOwn
              ? "border-primary/20 bg-primary text-primary-foreground rounded-br-sm"
              : "border-border bg-card text-card-foreground rounded-bl-sm",
            failed && "border-destructive/50",
          )}
        >
          {!isOwn && isGroup && (
            <p className="text-primary mb-1 text-xs font-semibold">
              {senderName}
            </p>
          )}

          {message.forwardedFrom && (
            <p className="mb-1 flex items-center gap-1 text-[11px] italic opacity-70">
              <Forward className="size-3" /> Forwarded from{" "}
              {message.forwardedFrom.senderName}
            </p>
          )}

          {message.replyTo && (
            <div
              className={cn(
                "mb-1.5 border-l-2 pl-2 text-xs opacity-80",
                isOwn ? "border-primary-foreground/50" : "border-primary",
              )}
            >
              <p className="font-medium">{message.replyTo.senderName}</p>
              <p className="line-clamp-2">
                {message.replyTo.body || "Attachment"}
              </p>
            </div>
          )}

          {message.deletedForEveryone ? (
            <p className="italic opacity-70">This message was deleted</p>
          ) : editing ? (
            <div className="w-full min-w-48 space-y-2">
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={3}
                maxLength={5000}
                className="bg-background text-foreground"
                aria-label="Edit message"
                autoFocus
              />
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
                  <X className="size-3" /> Cancel
                </Button>
                <Button
                  type="button"
                  size="xs"
                  onClick={() => void saveEdit()}
                  disabled={saving || !draft.trim()}
                >
                  {saving ? "Saving" : "Save"}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {message.type === "IMAGE" && message.mediaUrl && (
                <div className="relative my-1 aspect-[4/3] w-64 max-w-full overflow-hidden rounded-lg bg-black/10 sm:w-80">
                  <Image
                    src={message.mediaUrl}
                    alt={message.mediaName || "Shared image"}
                    fill
                    sizes="320px"
                    className="object-cover"
                  />
                </div>
              )}
              {message.type === "VIDEO" && message.mediaUrl && (
                <video
                  src={message.mediaUrl}
                  controls
                  playsInline
                  className="my-1 aspect-video w-72 max-w-full rounded-lg bg-black"
                />
              )}
              {message.type === "VOICE" && message.mediaUrl && (
                <audio
                  src={message.mediaUrl}
                  controls
                  className="my-1 w-64 max-w-full"
                />
              )}
              {message.type === "FILE" && message.mediaUrl && (
                <a
                  href={message.mediaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="my-1 flex w-64 max-w-full items-center gap-3 rounded-lg bg-black/5 p-3 dark:bg-white/10"
                >
                  <Download className="size-5 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {message.mediaName || "File"}
                    </span>
                    {message.mediaSize && (
                      <span className="block text-[11px] opacity-70">
                        {formatBytes(message.mediaSize)}
                      </span>
                    )}
                  </span>
                </a>
              )}
              {message.type === "POST_SHARE" && message.sharedPost && (
                <Link
                  href={`/post/${message.sharedPost.id}`}
                  className="border-border bg-card text-card-foreground my-1 block w-64 max-w-full overflow-hidden rounded-lg border"
                >
                  {message.sharedPost.thumbnailUrl && (
                    <div className="bg-muted relative aspect-[16/9]">
                      <Image
                        src={message.sharedPost.thumbnailUrl}
                        alt="Shared post"
                        fill
                        sizes="256px"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-2 p-2.5">
                    <UserAvatar
                      name={message.sharedPost.author.name}
                      username={message.sharedPost.author.username}
                      avatarUrl={message.sharedPost.author.avatarUrl}
                      size="xs"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold">
                        {message.sharedPost.author.name}
                      </span>
                      <span className="text-muted-foreground line-clamp-1 block text-[11px]">
                        {message.sharedPost.caption || "View post"}
                      </span>
                    </span>
                  </div>
                </Link>
              )}
              {message.type === "CALL_LOG" && (
                <CallLogBody
                  body={message.body}
                  outgoing={isOwn}
                  onCallBack={onCallBack}
                />
              )}
              {message.body && message.type !== "CALL_LOG" && (
                <p className="text-sm break-words whitespace-pre-wrap">
                  {message.body}
                </p>
              )}
            </>
          )}

          <div
            className={cn(
              "mt-1 flex items-center justify-end gap-1 text-[10px]",
              isOwn ? "text-primary-foreground/70" : "text-muted-foreground",
            )}
          >
            {message.isEdited && <span>edited</span>}
            <span>{shortTime(message.createdAt)}</span>
            {isOwn &&
              !message.id.startsWith("temp:") &&
              (message.deliveryStatus === "seen" ? (
                <CheckCheck className="size-3.5 text-sky-300" />
              ) : message.deliveryStatus === "delivered" ? (
                <CheckCheck className="size-3.5" />
              ) : (
                <Check className="size-3.5" />
              ))}
            {isOwn && sending && <Clock3 className="size-3.5" />}
            {isOwn && failed && <AlertCircle className="size-3.5" />}
          </div>
        </div>

        {message.reactions.length > 0 && (
          <div
            className={cn("mt-1 flex flex-wrap gap-1", isOwn && "justify-end")}
          >
            {message.reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                onClick={() => void react(reaction.emoji)}
                className={cn(
                  "hover:bg-accent rounded-full border px-2 py-0.5 text-[11px]",
                  reaction.userIds.includes(viewerId)
                    ? "border-primary/40 bg-primary/10 text-foreground"
                    : "border-border bg-card text-card-foreground",
                )}
                aria-label={`${reaction.emoji} reaction, ${reaction.count}`}
              >
                {reaction.emoji} {reaction.count}
              </button>
            ))}
          </div>
        )}

        {failed ? (
          <Button
            type="button"
            variant="destructive"
            size="xs"
            className="mt-1"
            onClick={() => onRetry(message)}
          >
            Retry
          </Button>
        ) : (
          <div
            className={cn(
              "border-border bg-popover absolute top-0 flex items-center gap-0.5 rounded-lg border p-0.5 opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100",
              isOwn ? "right-full mr-1" : "left-full ml-1",
            )}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setShowReactions((value) => !value)}
              aria-label="React to message"
            >
              <SmilePlus className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onReply(message)}
              aria-label="Reply to message"
            >
              <CornerUpLeft className="size-3.5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Message actions"
                  />
                }
              >
                <MoreHorizontal className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align={isOwn ? "end" : "start"}>
                <DropdownMenuItem onClick={() => onForward(message)}>
                  <Forward className="size-4" /> Forward
                </DropdownMenuItem>
                {message.body && (
                  <DropdownMenuItem onClick={() => void copyText()}>
                    <Copy className="size-4" /> Copy text
                  </DropdownMenuItem>
                )}
                {isOwn && canEditMessage(message) && (
                  <DropdownMenuItem
                    onClick={() => {
                      setDraft(message.body ?? "");
                      setEditing(true);
                    }}
                  >
                    <Pencil className="size-4" /> Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => void remove("me")}
                  variant="destructive"
                >
                  <Trash2 className="size-4" /> Delete for me
                </DropdownMenuItem>
                {isOwn && canDeleteForEveryone(message) && (
                  <DropdownMenuItem
                    onClick={() => void remove("everyone")}
                    variant="destructive"
                  >
                    <Trash2 className="size-4" /> Delete for everyone
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        {showReactions && (
          <div
            className={cn(
              "border-border bg-popover absolute bottom-full z-10 mb-1 flex gap-1 rounded-full border p-1 shadow-md",
              isOwn ? "right-0" : "left-0",
            )}
          >
            {REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                onClick={() => void react(reaction)}
                className="hover:bg-accent rounded-full px-2 py-1 text-[11px] font-medium"
              >
                {reaction}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
