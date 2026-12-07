"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AtSign,
  Heart,
  Loader2,
  MessageCircle,
  PhoneMissed,
  Tag,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiPost } from "@/src/lib/api";
import { timeAgo } from "@/src/lib/utils";
import type { NotificationDTO } from "@/src/types";

interface NotificationRowProps {
  notification: NotificationDTO;
  /** Called after a follow-back / request response so the list can refresh. */
  onChanged: () => void;
}

function targetHref(notification: NotificationDTO): string {
  switch (notification.type) {
    case "FOLLOW":
    case "FOLLOW_REQUEST":
      return `/profile/${notification.actor.username}`;
    case "MISSED_CALL":
      return "/calls";
    case "NEW_MESSAGE":
    case "STORY_REPLY":
      return notification.conversationId
        ? `/messages/${notification.conversationId}`
        : "/messages";
    default:
      return notification.postId
        ? `/post/${notification.postId}`
        : `/profile/${notification.actor.username}`;
  }
}

function typeBadge(type: NotificationDTO["type"]): {
  bg: string;
  icon: ReactNode;
} {
  const iconProps = { className: "size-2.5 text-white" } as const;
  switch (type) {
    case "POST_LIKE":
    case "COMMENT_LIKE":
      return { bg: "bg-rose-500", icon: <Heart {...iconProps} fill="currentColor" /> };
    case "COMMENT":
    case "COMMENT_REPLY":
    case "MENTION":
      // Info blue from the design system (#0270C9).
      return { bg: "bg-[#0270C9]", icon: <MessageCircle {...iconProps} /> };
    case "FOLLOW":
    case "FOLLOW_REQUEST":
      // Brand teal (#00838F).
      return { bg: "bg-[#00838F]", icon: <UserPlus {...iconProps} /> };
    case "TAG":
      return { bg: "bg-amber-500", icon: <Tag {...iconProps} /> };
    case "MISSED_CALL":
      return { bg: "bg-red-500", icon: <PhoneMissed {...iconProps} /> };
    case "STORY_REPLY":
      // Gradient end blue (#0F68A9) — distinct from the follow teal.
      return { bg: "bg-[#0F68A9]", icon: <AtSign {...iconProps} /> };
    default:
      return { bg: "bg-primary", icon: <MessageCircle {...iconProps} /> };
  }
}

function body(notification: NotificationDTO): ReactNode {
  const name = (
    <span className="font-semibold">{notification.actor.name}</span>
  );
  const preview = notification.message?.trim();
  switch (notification.type) {
    case "POST_LIKE":
      return <>{name} liked your post</>;
    case "COMMENT":
      return (
        <>
          {name} commented{preview ? `: ${preview}` : " on your post"}
        </>
      );
    case "COMMENT_LIKE":
      return <>{name} liked your comment</>;
    case "COMMENT_REPLY":
      return (
        <>
          {name} replied{preview ? `: ${preview}` : " to your comment"}
        </>
      );
    case "FOLLOW":
      return <>{name} started following you</>;
    case "FOLLOW_REQUEST":
      return <>{name} requested to follow you</>;
    case "MENTION":
      return <>{name} mentioned you{preview ? `: ${preview}` : ""}</>;
    case "TAG":
      return <>{name} tagged you in a post</>;
    case "MISSED_CALL":
      return (
        <>
          <span className="font-semibold">
            Missed {notification.message === "VIDEO" ? "video" : "audio"} call
          </span>{" "}
          <span className="text-muted-foreground">
            from {notification.actor.name}
          </span>
        </>
      );
    case "STORY_REPLY":
      return (
        <>
          {name} replied to your story{preview ? `: ${preview}` : ""}
        </>
      );
    case "NEW_MESSAGE":
      return (
        <>
          {name} sent you a message{preview ? `: ${preview}` : ""}
        </>
      );
    default:
      return <>{name} sent you a notification</>;
  }
}

export function NotificationRow({
  notification,
  onChanged,
}: NotificationRowProps) {
  const [pending, setPending] = useState<"follow" | "accept" | "decline" | null>(
    null,
  );
  const badge = typeBadge(notification.type);

  async function followBack() {
    if (pending) return;
    setPending("follow");
    try {
      await apiPost(`/api/users/${notification.actor.id}/follow`);
      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't follow back",
      );
    } finally {
      setPending(null);
    }
  }

  async function respondRequest(action: "accept" | "decline") {
    if (pending) return;
    setPending(action);
    try {
      await apiPost(
        `/api/users/me/follow-requests/${notification.actor.id}/${action}`,
      );
      toast.success(
        action === "accept" ? "Follow request accepted" : "Request declined",
      );
      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't update request",
      );
    } finally {
      setPending(null);
    }
  }

  const showFollowBack =
    notification.type === "FOLLOW" && notification.isFollowingActor === false;
  const showRequestActions = notification.type === "FOLLOW_REQUEST";

  return (
    <div className="hover:bg-accent/40 flex items-center gap-3 px-4 py-3 transition-colors">
      <Link href={targetHref(notification)} className="relative shrink-0">
        <UserAvatar
          name={notification.actor.name}
          username={notification.actor.username}
          avatarUrl={notification.actor.avatarUrl}
          size="md"
        />
        <span
          className={`ring-background absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full ring-2 ${badge.bg}`}
          aria-hidden
        >
          {badge.icon}
        </span>
      </Link>

      <Link href={targetHref(notification)} className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm">{body(notification)}</p>
        <p className="text-muted-foreground mt-0.5 text-xs">
          {timeAgo(notification.createdAt)}
        </p>
      </Link>

      {notification.postPreview && (
        <Link
          href={targetHref(notification)}
          className="bg-muted relative size-11 shrink-0 overflow-hidden rounded-lg"
          aria-label="View post"
        >
          {notification.postPreview.mediaType === "VIDEO" ? (
            <video
              src={notification.postPreview.mediaUrl}
              className="size-full object-cover"
              muted
              playsInline
            />
          ) : (
            <Image
              src={notification.postPreview.mediaUrl}
              alt="Post"
              fill
              sizes="44px"
              className="object-cover"
            />
          )}
        </Link>
      )}

      {showFollowBack && (
        <Button
          size="sm"
          disabled={pending !== null}
          onClick={() => void followBack()}
          aria-label={`Follow ${notification.actor.name} back`}
        >
          {pending === "follow" ? <Loader2 className="animate-spin" /> : null}
          Follow back
        </Button>
      )}

      {showRequestActions && (
        <div className="flex shrink-0 gap-1.5">
          <Button
            size="sm"
            disabled={pending !== null}
            onClick={() => void respondRequest("accept")}
            aria-label={`Accept follow request from ${notification.actor.name}`}
          >
            {pending === "accept" ? <Loader2 className="animate-spin" /> : null}
            Accept
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending !== null}
            onClick={() => void respondRequest("decline")}
          >
            Decline
          </Button>
        </div>
      )}
    </div>
  );
}
