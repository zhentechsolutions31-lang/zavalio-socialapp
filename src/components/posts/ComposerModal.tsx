"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { PostComposer } from "@/src/components/posts/PostComposer";
import { useUIStore } from "@/src/store/useUIStore";

export function ComposerModal() {
  const isComposeOpen = useUIStore((s) => s.isComposeOpen);
  const setComposeOpen = useUIStore((s) => s.setComposeOpen);
  const queryClient = useQueryClient();

  return (
    <Dialog open={isComposeOpen} onOpenChange={setComposeOpen}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create post</DialogTitle>
        </DialogHeader>
        <PostComposer
          onCreated={() => {
            setComposeOpen(false);
            queryClient.invalidateQueries({ queryKey: ["feed"] });
            queryClient.invalidateQueries({ queryKey: ["explore"] });
            queryClient.invalidateQueries({ queryKey: ["profile-posts"] });
            queryClient.invalidateQueries({ queryKey: ["hashtag"] });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
