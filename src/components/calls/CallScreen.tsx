"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { useCall } from "@/src/components/calls/CallProvider";
import { useCallStore } from "@/src/store/useCallStore";
import { cn } from "@/src/lib/utils";
import { formatDuration } from "@/src/lib/call-utils";

function StreamVideo({
  stream,
  muted,
  mirror,
  className,
}: {
  stream: MediaStream | null;
  muted: boolean;
  mirror?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={cn("h-full w-full object-cover", mirror && "-scale-x-100", className)}
    />
  );
}

function StreamAudio({
  stream,
  muted,
}: {
  stream: MediaStream | null;
  muted: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
}

function ControlButton({
  label,
  onClick,
  active,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "flex h-14 w-14 items-center justify-center rounded-full backdrop-blur transition",
        danger
          ? "bg-red-500 text-white hover:bg-red-600"
          : active
            ? "bg-white/15 text-white hover:bg-white/25"
            : "bg-white text-slate-900 hover:bg-white/90",
      )}
    >
      {children}
    </button>
  );
}

export function CallScreen() {
  const screenState = useCallStore((state) => state.screenState);
  const callType = useCallStore((state) => state.callType);
  const remoteUser = useCallStore((state) => state.remoteUser);
  const durationSec = useCallStore((state) => state.durationSec);
  const micOn = useCallStore((state) => state.micOn);
  const camOn = useCallStore((state) => state.camOn);
  const speakerOn = useCallStore((state) => state.speakerOn);
  const setSpeaker = useCallStore((state) => state.setSpeaker);

  const {
    endCall,
    localStream,
    remoteStream,
    remoteMicOn,
    remoteCamOn,
    toggleMic,
    toggleCam,
    flipCamera,
  } = useCall();

  const [pip, setPip] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  // Esc never ends an active call (too destructive for a stray keypress).
  // Once the call has ended, Esc just dismisses the "Call ended" screen
  // early — it auto-resets after 2s anyway.
  useEffect(() => {
    if (screenState !== "ended") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        useCallStore.getState().reset();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [screenState]);

  if (screenState === "idle" || !remoteUser) return null;

  const isVideo = callType === "VIDEO";
  const showRemoteVideo = isVideo && remoteCamOn && Boolean(remoteStream);
  const showSelfVideo = isVideo && camOn && Boolean(localStream);
  const displayName = remoteUser.name;

  const statusLabel =
    screenState === "dialing"
      ? "Calling…"
      : screenState === "ringing"
        ? "Ringing…"
        : screenState === "connecting"
          ? "Connecting…"
          : screenState === "reconnecting"
            ? "Reconnecting…"
            : screenState === "in-call"
              ? formatDuration(durationSec)
              : screenState === "ended"
                ? durationSec > 0
                  ? `Call ended · ${formatDuration(durationSec)}`
                  : "Call ended"
                : "";

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (window.innerWidth < 640) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    setPip({
      x: event.clientX - dragRef.current.dx,
      y: event.clientY - dragRef.current.dy,
    });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-950 text-white">
      {/* Remote media / avatar */}
      <div className="relative flex-1 overflow-hidden">
        {showRemoteVideo ? (
          <StreamVideo
            stream={remoteStream}
            muted={!speakerOn}
            className="h-full w-full"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-5 bg-gradient-to-b from-slate-800 to-slate-900">
            <div className="relative">
              <span className="absolute inset-0 -m-3 animate-ping rounded-full bg-white/10" />
              <UserAvatar
                name={displayName}
                username={remoteUser.username}
                avatarUrl={remoteUser.avatarUrl}
                size="xl"
              />
            </div>
            <div className="text-center">
              <h2 className="text-2xl font-semibold">{displayName}</h2>
              {!remoteMicOn && (
                <p className="mt-1 flex items-center justify-center gap-1 text-sm text-white/60">
                  <MicOff className="size-3.5" /> Muted
                </p>
              )}
            </div>
          </div>
        )}
        {!showRemoteVideo && remoteStream && (
          <StreamAudio stream={remoteStream} muted={!speakerOn} />
        )}

        {/* Reconnecting banner */}
        {screenState === "reconnecting" && (
          <div className="absolute inset-x-0 top-4 flex justify-center">
            <span className="rounded-full bg-amber-500/90 px-3 py-1 text-xs font-medium text-slate-900">
              Reconnecting…
            </span>
          </div>
        )}

        {/* Self view PiP (draggable on desktop) */}
        {showSelfVideo && (
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            style={
              pip ? { left: pip.x, top: pip.y } : undefined
            }
            className={cn(
              "fixed z-[101] h-40 w-28 touch-none overflow-hidden rounded-xl border border-white/20 bg-slate-800 shadow-lg sm:cursor-grab sm:active:cursor-grabbing",
              !pip && "right-4 bottom-24",
            )}
          >
            <StreamVideo stream={localStream} muted mirror className="h-full w-full" />
          </div>
        )}
      </div>

      {/* Status + controls */}
      <div className="flex flex-col items-center gap-6 px-6 pb-10 pt-6">
        <p className="text-sm text-white/70">{statusLabel}</p>

        {screenState !== "ended" && (
          <div className="flex items-center justify-center gap-4">
            <ControlButton
              label={micOn ? "Mute microphone" : "Unmute microphone"}
              onClick={() => toggleMic(!micOn)}
              active={!micOn}
            >
              {micOn ? <Mic className="size-6" /> : <MicOff className="size-6" />}
            </ControlButton>

            {isVideo && (
              <>
                <ControlButton
                  label={camOn ? "Turn camera off" : "Turn camera on"}
                  onClick={() => toggleCam(!camOn)}
                  active={!camOn}
                >
                  {camOn ? (
                    <Video className="size-6" />
                  ) : (
                    <VideoOff className="size-6" />
                  )}
                </ControlButton>
                <ControlButton label="Flip camera" onClick={flipCamera}>
                  <SwitchCamera className="size-6" />
                </ControlButton>
              </>
            )}

            <ControlButton
              label={speakerOn ? "Speaker off" : "Speaker on"}
              onClick={() => setSpeaker(!speakerOn)}
              active={!speakerOn}
            >
              {speakerOn ? (
                <Volume2 className="size-6" />
              ) : (
                <VolumeX className="size-6" />
              )}
            </ControlButton>
          </div>
        )}

        {screenState !== "ended" && (
          <ControlButton label="End call" onClick={endCall} danger>
            <PhoneOff className="size-6" />
          </ControlButton>
        )}
      </div>
    </div>
  );
}
