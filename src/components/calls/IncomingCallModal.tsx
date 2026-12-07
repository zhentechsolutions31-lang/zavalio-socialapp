"use client";

import { useEffect, useRef } from "react";
import { Phone, PhoneOff, Video } from "lucide-react";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { useCall } from "@/src/components/calls/CallProvider";
import { useCallStore } from "@/src/store/useCallStore";

/** Full-screen incoming-call overlay, mountable on any page. */
export function IncomingCallModal() {
  const incomingCall = useCallStore((state) => state.incomingCall);
  const { acceptIncoming, declineIncoming } = useCall();
  const rootRef = useRef<HTMLDivElement>(null);

  // Esc declines the call; Tab is trapped inside the overlay and focus
  // lands on the accept button when the modal appears.
  useEffect(() => {
    if (!incomingCall) return;
    const root = rootRef.current;
    root
      ?.querySelector<HTMLButtonElement>('[aria-label="Accept call"]')
      ?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        declineIncoming();
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [incomingCall, declineIncoming]);

  if (!incomingCall) return null;

  const { caller, type } = incomingCall;
  const isVideo = type === "VIDEO";

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? "video" : "audio"} call from ${caller.name}`}
      className="fixed inset-0 z-[110] flex flex-col items-center justify-between bg-gradient-to-b from-slate-900 to-slate-800 px-6 py-12 text-white"
    >
      <div className="flex flex-col items-center gap-1 pt-8 text-center">
        <p className="text-sm tracking-wide text-white/70 uppercase">
          Incoming {isVideo ? "video" : "audio"} call
        </p>
      </div>

      <div className="flex flex-col items-center gap-5">
        <div className="relative">
          <span className="absolute inset-0 -m-3 animate-ping rounded-full bg-white/20" />
          <UserAvatar
            name={caller.name}
            username={caller.username}
            avatarUrl={caller.avatarUrl}
            size="xl"
          />
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-semibold">{caller.name}</h2>
          <p className="text-white/60">@{caller.username}</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-white/70">
          {isVideo ? <Video className="size-4" /> : <Phone className="size-4" />}
          {isVideo ? "Video call" : "Audio call"}
        </p>
      </div>

      <div className="flex w-full max-w-xs items-center justify-around pb-6">
        <button
          type="button"
          onClick={declineIncoming}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600"
          aria-label="Decline call"
        >
          <PhoneOff className="size-7" />
        </button>
        <button
          type="button"
          onClick={acceptIncoming}
          className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-green-500 text-white shadow-lg transition hover:bg-green-600"
          aria-label="Accept call"
        >
          {isVideo ? (
            <Video className="size-7" />
          ) : (
            <Phone className="size-7" />
          )}
        </button>
      </div>
    </div>
  );
}
