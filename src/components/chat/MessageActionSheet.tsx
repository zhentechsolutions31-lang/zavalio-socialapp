"use client";

import {
  Copy,
  CornerUpLeft,
  Forward,
  Info,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { cn } from "@/src/lib/utils";
import { CHAT_REACTIONS } from "@/src/components/chat/WhoReactedSheet";
import type { MessageDTO } from "@/src/types";

interface MessageActionSheetProps {
  message: MessageDTO;
  isOwn: boolean;
  canEdit: boolean;
  canDeleteForEveryone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReply: () => void;
  onReact: (reaction: string) => void;
  onForward: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onInfo: () => void;
  onDelete: (scope: "me" | "everyone") => void;
}

export function MessageActionSheet({
  message,
  isOwn,
  canEdit,
  canDeleteForEveryone,
  open,
  onOpenChange,
  onReply,
  onReact,
  onForward,
  onCopy,
  onEdit,
  onInfo,
  onDelete,
}: MessageActionSheetProps) {
  const close = () => onOpenChange(false);
  const itemClass =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-accent";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[70vh]">
        <SheetHeader>
          <SheetTitle>Message actions</SheetTitle>
          <SheetDescription className="line-clamp-2">
            {message.deletedForEveryone
              ? "This message was deleted"
              : message.body || message.mediaName || "Attachment"}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-1 overflow-y-auto px-4 pb-4">
          <div className="flex flex-wrap gap-1.5 pb-2">
            {CHAT_REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                onClick={() => {
                  onReact(reaction);
                  close();
                }}
                className="hover:bg-accent rounded-full border px-3 py-1.5 text-xs font-medium"
              >
                {reaction}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={itemClass}
            onClick={() => {
              onReply();
              close();
            }}
          >
            <CornerUpLeft className="size-4" /> Reply
          </button>
          <button
            type="button"
            className={itemClass}
            onClick={() => {
              onForward();
              close();
            }}
          >
            <Forward className="size-4" /> Forward
          </button>
          {message.body && (
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                onCopy();
                close();
              }}
            >
              <Copy className="size-4" /> Copy text
            </button>
          )}
          {isOwn && canEdit && (
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                onEdit();
                close();
              }}
            >
              <Pencil className="size-4" /> Edit
            </button>
          )}
          {isOwn && (
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                onInfo();
                close();
              }}
            >
              <Info className="size-4" /> Info
            </button>
          )}
          <button
            type="button"
            className={cn(itemClass, "text-destructive")}
            onClick={() => {
              onDelete("me");
              close();
            }}
          >
            <Trash2 className="size-4" /> Delete for me
          </button>
          {isOwn && canDeleteForEveryone && (
            <button
              type="button"
              className={cn(itemClass, "text-destructive")}
              onClick={() => {
                onDelete("everyone");
                close();
              }}
            >
              <Trash2 className="size-4" /> Delete for everyone
            </button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
