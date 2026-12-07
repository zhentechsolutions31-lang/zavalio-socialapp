"use client";

import { SmilePlus } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { cn } from "@/src/lib/utils";
import type { MessageDTO, UserDTO } from "@/src/types";

export const CHAT_REACTIONS = ["like", "love", "haha", "wow", "sad"];

interface WhoReactedSheetProps {
  message: MessageDTO;
  participants: UserDTO[];
  viewerId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReact: (reaction: string) => void;
}

export function WhoReactedSheet({
  message,
  participants,
  viewerId,
  open,
  onOpenChange,
  onReact,
}: WhoReactedSheetProps) {
  const byId = new Map(participants.map((user) => [user.id, user]));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[70vh]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <SmilePlus className="size-4" />
            Reactions
          </SheetTitle>
          <SheetDescription>
            Tap a reaction below to add or remove yours.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <div className="flex flex-wrap gap-1.5">
            {CHAT_REACTIONS.map((reaction) => {
              const mine = message.reactions.some(
                (item) =>
                  item.emoji === reaction &&
                  item.userIds.includes(viewerId),
              );
              return (
                <button
                  key={reaction}
                  type="button"
                  onClick={() => onReact(reaction)}
                  className={cn(
                    "hover:bg-accent rounded-full border px-3 py-1.5 text-xs font-medium",
                    mine
                      ? "border-primary/40 bg-primary/10"
                      : "border-border bg-card",
                  )}
                  aria-label={`${mine ? "Remove" : "Add"} ${reaction} reaction`}
                >
                  {reaction}
                </button>
              );
            })}
          </div>

          {message.reactions.map((reaction) => {
            const users = reaction.userIds
              .map((userId) => byId.get(userId))
              .filter((user): user is UserDTO => Boolean(user));
            return (
              <section key={reaction.emoji}>
                <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
                  {reaction.emoji} ({reaction.count})
                </p>
                <ul className="divide-border divide-y">
                  {users.map((user) => (
                    <li
                      key={user.id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <UserAvatar
                        name={user.name}
                        username={user.username}
                        avatarUrl={user.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {user.name}
                          {user.id === viewerId ? " (you)" : ""}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          @{user.username}
                        </p>
                      </div>
                    </li>
                  ))}
                  {users.length === 0 && (
                    <li className="text-muted-foreground py-2 text-sm">
                      {reaction.count}{" "}
                      {reaction.count === 1 ? "person" : "people"}
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
