"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Archive,
  BellOff,
  Crown,
  Loader2,
  LogOut,
  Pin,
  Save,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { UserPicker } from "@/src/components/chat/UserPicker";
import {
  activeParticipants,
  otherParticipant,
} from "@/src/components/chat/chat-utils";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/src/lib/api";
import { uploadToCloudinary } from "@/src/lib/upload";
import { useChatStore } from "@/src/store/useChatStore";
import type { ConversationDTO } from "@/src/types";

interface ChatDetailsPanelProps {
  open: boolean;
  onClose: () => void;
  conversation: ConversationDTO | null;
}

export function ChatDetailsPanel({
  open,
  onClose,
  conversation,
}: ChatDetailsPanelProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const viewerId = session?.user?.id ?? "";
  const [name, setName] = useState(conversation?.name ?? "");
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    conversation?.photoUrl ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!conversation) return null;
  const own = conversation.participants.find(
    (item) => item.userId === viewerId,
  );
  const isAdmin = conversation.isGroup && own?.role === "ADMIN";
  const members = activeParticipants(conversation);
  const directUser = conversation.isGroup
    ? null
    : otherParticipant(conversation, viewerId)?.user;

  async function refreshConversation() {
    const data = await apiGet<{ conversation: ConversationDTO }>(
      `/api/conversations/${conversation!.id}`,
    );
    useChatStore.getState().upsertConversation(data.conversation);
  }

  async function updateFlags(changes: Record<string, boolean>) {
    setBusy(true);
    try {
      const data = await apiPatch<{ conversation: ConversationDTO }>(
        `/api/conversations/${conversation!.id}`,
        changes,
      );
      useChatStore.getState().upsertConversation(data.conversation);
      toast.success("Conversation updated");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not update chat.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup() {
    if (!isAdmin || !name.trim()) return;
    setSaving(true);
    try {
      const data = await apiPatch<{ conversation: ConversationDTO }>(
        `/api/conversations/${conversation!.id}`,
        {
          name: name.trim(),
          ...(photoUrl !== conversation!.photoUrl ? { photoUrl } : {}),
        },
      );
      useChatStore.getState().upsertConversation(data.conversation);
      toast.success("Group updated");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not update group.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file || !isAdmin) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Group photos must be 5MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file, "avatars");
      setPhotoUrl(uploaded.url);
      const data = await apiPatch<{ conversation: ConversationDTO }>(
        `/api/conversations/${conversation!.id}`,
        { photoUrl: uploaded.url },
      );
      useChatStore.getState().upsertConversation(data.conversation);
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Photo upload failed.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function addMember() {
    if (!memberId || !isAdmin) return;
    setBusy(true);
    try {
      await apiPost(`/api/conversations/${conversation!.id}/members`, {
        userId: memberId,
      });
      setMemberId(null);
      await refreshConversation();
      toast.success("Member added");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not add member.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(userId: string, role: "ADMIN" | "MEMBER") {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await apiPost(
        `/api/conversations/${conversation!.id}/members/${encodeURIComponent(userId)}/${role === "ADMIN" ? "promote" : "demote"}`,
      );
      await refreshConversation();
      toast.success(role === "ADMIN" ? "Member promoted" : "Admin demoted");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not change role.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(userId: string) {
    const target = members.find((member) => member.userId === userId);
    const leaving = userId === viewerId;
    if (
      !window.confirm(
        leaving
          ? "Leave this group?"
          : `Remove ${target?.user.name ?? "member"}?`,
      )
    )
      return;
    setBusy(true);
    try {
      await apiDelete(
        `/api/conversations/${conversation!.id}/members/${encodeURIComponent(userId)}`,
      );
      if (leaving) {
        useChatStore.getState().removeConversation(conversation!.id);
        onClose();
        router.push("/messages");
      } else {
        await refreshConversation();
      }
      toast.success(leaving ? "You left the group" : "Member removed");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not remove member.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function clearHistory() {
    if (
      !window.confirm(
        "Clear this conversation from your account? This cannot be undone.",
      )
    )
      return;
    setBusy(true);
    try {
      await apiDelete(`/api/conversations/${conversation!.id}`);
      useChatStore.getState().setMessages(conversation!.id, [], "replace");
      useChatStore.getState().setHistoryMeta(conversation!.id, {
        nextCursor: null,
        hasMore: false,
        firstUnreadMessageId: null,
      });
      toast.success("Conversation cleared");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not clear chat.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {conversation.isGroup ? "Group details" : "Conversation details"}
          </DialogTitle>
          <DialogDescription>
            Manage members and conversation preferences.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <UserAvatar
            name={conversation.name || directUser?.name || "Group"}
            username={directUser?.username}
            avatarUrl={conversation.photoUrl || directUser?.avatarUrl}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              {conversation.name || directUser?.name || "Group"}
            </p>
            <p className="text-muted-foreground text-xs">
              {conversation.isGroup
                ? `${members.length} members`
                : `@${directUser?.username ?? ""}`}
            </p>
          </div>
          {directUser && (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/profile/${directUser.username}`} />}
            >
              Profile
            </Button>
          )}
        </div>

        {conversation.isGroup && isAdmin && (
          <div className="border-border space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">Edit group</p>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              aria-label="Group name"
            />
            <div className="flex gap-2">
              <label className="border-border hover:bg-accent flex-1 cursor-pointer rounded-md border px-3 py-2 text-center text-xs font-medium">
                {uploading ? "Uploading…" : "Change photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) =>
                    void uploadPhoto(event.target.files?.[0])
                  }
                />
              </label>
              <Button
                size="sm"
                onClick={() => void saveGroup()}
                disabled={saving || uploading || !name.trim()}
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void updateFlags({ isMuted: !own?.isMuted })}
          >
            <BellOff className="size-3.5" /> {own?.isMuted ? "Unmute" : "Mute"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void updateFlags({ isPinned: !own?.isPinned })}
          >
            <Pin className="size-3.5" /> {own?.isPinned ? "Unpin" : "Pin"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void updateFlags({ isArchived: !own?.isArchived })}
          >
            <Archive className="size-3.5" />{" "}
            {own?.isArchived ? "Unarchive" : "Archive"}
          </Button>
        </div>

        {conversation.isGroup && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Members</p>
            <ul className="divide-border border-border divide-y rounded-lg border">
              {members.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center gap-2 p-2.5"
                >
                  <UserAvatar
                    name={member.user.name}
                    username={member.user.username}
                    avatarUrl={member.user.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {member.user.name}
                      {member.userId === viewerId ? " (you)" : ""}
                    </p>
                    <p className="text-muted-foreground flex items-center gap-1 text-[11px]">
                      {member.role === "ADMIN" && <Crown className="size-3" />}
                      {member.role === "ADMIN" ? "Admin" : "Member"}
                    </p>
                  </div>
                  {isAdmin && member.userId !== viewerId && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={busy}
                        onClick={() =>
                          void changeRole(
                            member.userId,
                            member.role === "ADMIN" ? "MEMBER" : "ADMIN",
                          )
                        }
                      >
                        {member.role === "ADMIN" ? "Demote" : "Promote"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={busy}
                        onClick={() => void removeMember(member.userId)}
                        aria-label={`Remove ${member.user.name}`}
                      >
                        <UserMinus className="size-3.5" />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {isAdmin && (
              <div className="bg-muted/50 space-y-2 rounded-lg p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium">
                  <UserPlus className="size-3.5" /> Add member
                </p>
                <UserPicker
                  selectedIds={memberId ? [memberId] : []}
                  onChange={(ids) => setMemberId(ids[0] ?? null)}
                  excludeIds={[
                    viewerId,
                    ...members.map((member) => member.userId),
                  ]}
                  maxSelected={1}
                  placeholder="Search people to add"
                />
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!memberId || busy}
                  onClick={() => void addMember()}
                >
                  {busy && <Loader2 className="size-3.5 animate-spin" />} Add to
                  group
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="border-border space-y-2 border-t pt-3">
          <Button
            variant="destructive"
            size="sm"
            className="w-full"
            disabled={busy}
            onClick={() => void clearHistory()}
          >
            <Trash2 className="size-3.5" /> Clear conversation
          </Button>
          {conversation.isGroup && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={busy}
              onClick={() => void removeMember(viewerId)}
            >
              <LogOut className="size-3.5" /> Leave group
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
