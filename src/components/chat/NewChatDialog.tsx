"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ImagePlus, Loader2, Users } from "lucide-react";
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
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { UserPicker } from "@/src/components/chat/UserPicker";
import { apiPost } from "@/src/lib/api";
import { uploadToCloudinary } from "@/src/lib/upload";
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
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setMode("direct");
      setSelectedIds([]);
      setGroupName("");
      setPhotoUrl(null);
      setUploadingPhoto(false);
      setError(null);
      setSubmitting(false);
    }
    onOpenChange(nextOpen);
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Group photos must be 5MB or smaller.");
      return;
    }
    setUploadingPhoto(true);
    setError(null);
    try {
      const uploaded = await uploadToCloudinary(file, "avatars");
      setPhotoUrl(uploaded.url);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Photo upload failed.",
      );
    } finally {
      setUploadingPhoto(false);
    }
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
          ? {
              name: groupName.trim(),
              memberIds: selectedIds,
              ...(photoUrl ? { photoUrl } : {}),
            }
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
          <>
            <div className="flex items-center gap-3">
              <UserAvatar
                name={groupName.trim() || "Group"}
                avatarUrl={photoUrl}
                size="lg"
              />
              <label className="border-border hover:bg-accent flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium">
                <ImagePlus className="size-4" />
                {uploadingPhoto
                  ? "Uploading…"
                  : photoUrl
                    ? "Change group photo"
                    : "Add group photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingPhoto}
                  onChange={(event) =>
                    void uploadPhoto(event.target.files?.[0])
                  }
                />
              </label>
            </div>
            <Input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="Group name"
              maxLength={100}
              aria-label="Group name"
            />
          </>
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
              uploadingPhoto ||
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
