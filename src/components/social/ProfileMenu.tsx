"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Ban,
  Flag,
  Link2,
  Loader2,
  MoreHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { ReportDialog } from "@/src/components/posts/ReportDialog";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { apiDelete, apiPost } from "@/src/lib/api";

interface ProfileMenuProps {
  user: {
    id: string;
    name: string;
    username: string;
    isMutedByMe?: boolean;
  };
}

export function ProfileMenu({ user }: ProfileMenuProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [muted, setMuted] = useState(user.isMutedByMe ?? false);
  const [pending, setPending] = useState<"mute" | "block" | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  if (session?.user?.id === user.id) return null;

  async function toggleMute() {
    if (pending) return;
    const previous = muted;
    setMuted(!previous);
    setPending("mute");
    try {
      const result = previous
        ? await apiDelete<{ muted: boolean }>(`/api/users/${user.id}/mute`)
        : await apiPost<{ muted: boolean }>(`/api/users/${user.id}/mute`);
      setMuted(result.muted);
      toast.success(
        result.muted ? `Muted @${user.username}` : `Unmuted @${user.username}`,
      );
      for (const queryKey of [
        ["feed"],
        ["explore"],
        ["profile-posts", user.username],
        ["hashtag"],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      router.refresh();
    } catch (error) {
      setMuted(previous);
      toast.error(
        error instanceof Error ? error.message : "Couldn't update mute",
      );
    } finally {
      setPending(null);
    }
  }

  async function block() {
    if (
      !window.confirm(
        `Block @${user.username}? You will unfollow each other and won't be able to view each other's profiles or posts.`,
      )
    ) {
      return;
    }
    setPending("block");
    try {
      await apiPost<{ blocked: boolean }>(`/api/users/${user.id}/block`);
      toast.success(`Blocked @${user.username}`);
      for (const queryKey of [
        ["feed"],
        ["explore"],
        ["profile-posts"],
        ["saved"],
        ["liked"],
        ["hashtag"],
        ["connections"],
        ["suggestions"],
        ["user-search"],
        ["follow-requests"],
        ["notifications"],
        ["blocked-users"],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      router.push("/feed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't block user",
      );
    } finally {
      setPending(null);
    }
  }

  async function copyProfileLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/profile/${user.username}`,
      );
      toast.success("Profile link copied");
    } catch {
      toast.error("Couldn't copy link");
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon-sm"
              disabled={pending !== null}
              aria-label={`More options for ${user.name}`}
            />
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem onClick={() => void copyProfileLink()}>
            <Link2 /> Copy profile link
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void toggleMute()}>
            {muted ? <Volume2 /> : <VolumeX />}
            {muted ? "Unmute" : "Mute"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setTimeout(() => setReportOpen(true), 0)}
          >
            <Flag /> Report user
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => void block()}>
            <Ban /> Block
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ReportDialog
        targetType="USER"
        targetId={user.id}
        open={reportOpen}
        onOpenChange={setReportOpen}
      />
    </>
  );
}
