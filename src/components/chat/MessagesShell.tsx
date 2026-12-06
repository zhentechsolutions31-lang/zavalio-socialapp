"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ConversationList } from "@/src/components/chat/ConversationList";
import { NewChatDialog } from "@/src/components/chat/NewChatDialog";
import { cn } from "@/src/lib/utils";

export function MessagesShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [newChatOpen, setNewChatOpen] = useState(false);
  const showListOnMobile = pathname === "/messages";

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] lg:h-dvh">
      <div
        className={cn(
          "w-full min-w-0 lg:flex lg:w-[350px] lg:shrink-0 xl:w-[380px]",
          !showListOnMobile && "hidden",
        )}
      >
        <ConversationList onNewChat={() => setNewChatOpen(true)} />
      </div>
      {showListOnMobile ? (
        <div className="bg-muted/20 hidden min-w-0 flex-1 items-center justify-center lg:flex">
          <div className="max-w-sm px-6 text-center">
            <div className="bg-muted mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl">
              <MessageCircle className="text-muted-foreground size-7" />
            </div>
            <h2 className="text-lg font-semibold">Your conversations</h2>
            <p className="text-muted-foreground mt-2 text-sm">
              Select a chat to read and send messages, or start a new
              conversation.
            </p>
          </div>
        </div>
      ) : (
        <div className="min-w-0 flex-1">{children}</div>
      )}
      <NewChatDialog open={newChatOpen} onOpenChange={setNewChatOpen} />
    </div>
  );
}
