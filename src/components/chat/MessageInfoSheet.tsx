"use client";

import { CheckCheck } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { shortTime } from "@/src/lib/utils";
import type { MessageDTO, UserDTO } from "@/src/types";

interface MessageInfoSheetProps {
  message: MessageDTO;
  participants: UserDTO[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MessageInfoSheet({
  message,
  participants,
  open,
  onOpenChange,
}: MessageInfoSheetProps) {
  const others = participants.filter((user) => user.id !== message.senderId);
  const seenIds = new Set(message.seenBy);
  const deliveredIds = new Set(
    message.deliveredTo ??
      (message.deliveryStatus === "delivered" ||
      message.deliveryStatus === "seen"
        ? others.map((user) => user.id)
        : []),
  );
  const seenUsers = others.filter((user) => seenIds.has(user.id));
  const deliveredUsers = others.filter(
    (user) => deliveredIds.has(user.id) && !seenIds.has(user.id),
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[70vh]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <CheckCheck className="size-4 text-teal-500" />
            Message info
          </SheetTitle>
          <SheetDescription>
            Sent {shortTime(message.createdAt)}
            {message.isEdited ? " · Edited" : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <section>
            <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
              Seen by ({seenUsers.length})
            </p>
            {seenUsers.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                No one has seen this yet.
              </p>
            ) : (
              <ul className="divide-border divide-y">
                {seenUsers.map((user) => (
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
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{user.username}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
              Delivered to ({deliveredUsers.length})
            </p>
            {deliveredUsers.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                {seenUsers.length > 0
                  ? "Everyone who received it has seen it."
                  : "Not delivered yet."}
              </p>
            ) : (
              <ul className="divide-border divide-y">
                {deliveredUsers.map((user) => (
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
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{user.username}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
