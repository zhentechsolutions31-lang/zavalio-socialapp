"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { UserPicker } from "@/src/components/chat/UserPicker";
import { apiPost } from "@/src/lib/api";
import { useChatStore } from "@/src/store/useChatStore";
import { cn } from "@/src/lib/utils";
import type { ConversationDTO } from "@/src/types";

interface NewChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewChatDialog({ open, onOpenChange }: NewChatDialogProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setMode("direct");
      setSelectedIds([]);
      setGroupName("");
      setError(null);
      setSubmitting(false);
    }
    onOpenChange(nextOpen);
  }

  async function createConversation() {
    if (!session?.user?.id || selectedIds.length === 0 || submitting) return;
    if (mode === "group" && !groupName.trim()) {
      setError("Enter a group name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiPost<{ conversation: ConversationDTO }>(
        mode === "group" ? "/api/conversations/group" : "/api/conversations",
        mode === "group"
          ? { name: groupName.trim(), memberIds: selectedIds }
          : { userId: selectedIds[0] },
      );
      useChatStore.getState().upsertConversation(data.conversation);
      handleOpenChange(false);
      router.push(`/messages/${data.conversation.id}`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not start chat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            Start a private chat or create a group conversation.
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
          <button
            type="button"
            onClick={() => {
              setMode("direct");
              setSelectedIds([]);
              setError(null);
            }}
            className={cn(
              "rounded-md px-3 py-2 text-sm font-medium transition-colors",
              mode === "direct"
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Direct message
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("group");
              setSelectedIds([]);
              setError(null);
            }}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              mode === "group"
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Users className="size-4" /> New group
          </button>
        </div>

        {mode === "group" && (
          <Input
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            placeholder="Group name"
            maxLength={100}
            aria-label="Group name"
          />
        )}

        <UserPicker
          selectedIds={selectedIds}
          onChange={setSelectedIds}
          excludeIds={session?.user?.id ? [session.user.id] : []}
          maxSelected={mode === "direct" ? 1 : 49}
          autoFocus
        />

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            onClick={createConversation}
            disabled={
              submitting ||
              selectedIds.length === 0 ||
              (mode === "group" && !groupName.trim())
            }
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {mode === "group" ? "Create group" : "Start chat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
