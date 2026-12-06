"use client";

import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { MapPin, Link2, Calendar, Edit, Phone, Video } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/src/components/ui/button";
import { FollowButton } from "@/src/components/social/FollowButton";
import { ProfileMenu } from "@/src/components/social/ProfileMenu";
import { useCall } from "@/src/components/calls/CallProvider";
import { useCallStore } from "@/src/store/useCallStore";
import type { UserDTO } from "@/src/types";

interface ProfileData {
  id: string;
  name: string;
  username: string;
  bio?: string | null;
  website?: string | null;
  location?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  isPrivate: boolean;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isFollowedByMe: boolean;
  isFollowingMe: boolean;
  hasPendingRequest: boolean;
  isMutedByMe?: boolean;
  isOwnProfile: boolean;
  lastSeenAt?: Date | null;
  createdAt: Date;
}

interface ProfileHeaderProps {
  profile: ProfileData;
}

export function ProfileHeader({ profile }: ProfileHeaderProps) {
  const {
    name,
    username,
    bio,
    website,
    location,
    avatarUrl,
    coverUrl,
    isPrivate,
    postsCount,
    followersCount,
    followingCount,
    isOwnProfile,
    createdAt,
  } = profile;

  const { startCall } = useCall();
  const callBusy = useCallStore((state) => state.screenState !== "idle");

  const callUser: UserDTO = {
    id: profile.id,
    name: profile.name,
    username: profile.username,
    avatarUrl: profile.avatarUrl ?? null,
    isPrivate: profile.isPrivate,
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
    postsCount: profile.postsCount,
  };

  return (
    <div>
      {/* Cover photo */}
      <div className="bg-muted relative h-32 sm:h-44">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverUrl}
            alt="Cover"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="from-primary/30 to-primary/10 h-full w-full bg-gradient-to-br" />
        )}
      </div>

      {/* Avatar + action row */}
      <div className="px-4">
        <div className="-mt-10 mb-3 flex items-end justify-between">
          <div className="ring-background rounded-full ring-4">
            <UserAvatar
              name={name}
              username={username}
              avatarUrl={avatarUrl}
              size="xl"
            />
          </div>

          <div className="mt-2 flex gap-2">
            {isOwnProfile ? (
              <Link
                href="/settings/profile"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Edit size={15} className="mr-1" />
                Edit profile
              </Link>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={callBusy}
                  onClick={() =>
                    startCall({ remoteUser: callUser, type: "AUDIO" })
                  }
                  aria-label={`Call ${name}`}
                >
                  <Phone />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={callBusy}
                  onClick={() =>
                    startCall({ remoteUser: callUser, type: "VIDEO" })
                  }
                  aria-label={`Video call ${name}`}
                >
                  <Video />
                </Button>
                <FollowButton user={profile} size="sm" />
                <ProfileMenu user={profile} />
              </>
            )}
          </div>
        </div>

        {/* Name + username */}
        <div className="mb-2">
          <div className="flex items-center gap-1.5">
            <h1 className="text-lg leading-tight font-bold">{name}</h1>
            {isPrivate && (
              <span
                className="text-muted-foreground text-sm"
                title="Private account"
              >
                🔒
              </span>
            )}
          </div>
          <p className="text-muted-foreground text-sm">@{username}</p>
        </div>

        {/* Bio */}
        {bio && <p className="mb-3 text-sm whitespace-pre-wrap">{bio}</p>}

        {/* Meta links */}
        <div className="text-muted-foreground mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {location && (
            <span className="flex items-center gap-1">
              <MapPin size={13} /> {location}
            </span>
          )}
          {website && (
            <a
              href={website.startsWith("http") ? website : `https://${website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary flex items-center gap-1 hover:underline"
            >
              <Link2 size={13} /> {website.replace(/^https?:\/\//, "")}
            </a>
          )}
          <span className="flex items-center gap-1">
            <Calendar size={13} /> Joined{" "}
            {new Date(createdAt).toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>

        {/* Stats */}
        <div className="mb-4 flex gap-5 text-sm">
          <span>
            <strong>{postsCount}</strong>{" "}
            <span className="text-muted-foreground">Posts</span>
          </span>
          <Link
            href={`/profile/${username}/followers`}
            className="hover:underline"
          >
            <strong>{followersCount}</strong>{" "}
            <span className="text-muted-foreground">Followers</span>
          </Link>
          <Link
            href={`/profile/${username}/following`}
            className="hover:underline"
          >
            <strong>{followingCount}</strong>{" "}
            <span className="text-muted-foreground">Following</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
