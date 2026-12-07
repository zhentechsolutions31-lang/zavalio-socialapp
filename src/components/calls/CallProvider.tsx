"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { useSocket } from "@/src/hooks/useSocket";
import { useWebRTC } from "@/src/hooks/useWebRTC";
import { apiPost } from "@/src/lib/api";
import { startRingtone, stopRingtone } from "@/src/lib/ringtone";
import { SOCKET_EVENTS } from "@/src/lib/constants";
import { useCallStore } from "@/src/store/useCallStore";
import type {
  CallInitiatePayload,
  CallType,
  ConversationDTO,
  UserDTO,
} from "@/src/types";
import { IncomingCallModal } from "@/src/components/calls/IncomingCallModal";

// Lazy-load the call screen (same pattern as StoriesLazy): it needs browser
// media APIs, so ssr: false. The chunk only loads once a call is active —
// see the screenState gate at the bottom of this provider.
const CallScreen = dynamic(
  () =>
    import("@/src/components/calls/CallScreen").then((m) => m.CallScreen),
  { ssr: false },
);

interface StartCallInput {
  remoteUser: UserDTO;
  type: CallType;
  conversationId?: string;
}

interface CallContextValue {
  startCall: (input: StartCallInput) => void;
  acceptIncoming: () => void;
  declineIncoming: () => void;
  endCall: () => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteMicOn: boolean;
  remoteCamOn: boolean;
  toggleMic: (on: boolean) => void;
  toggleCam: (on: boolean) => void;
  flipCamera: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

export function useCall(): CallContextValue {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error("useCall must be used within a CallProvider");
  }
  return context;
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket, emit } = useSocket();
  const webrtc = useWebRTC(socket);
  const webrtcRef = useRef(webrtc);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    webrtcRef.current = webrtc;
  });

  const resetSoon = useCallback((delay = 2000) => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      resetTimerRef.current = null;
      useCallStore.getState().reset();
    }, delay);
  }, []);

  // Start/stop the in-call duration timer as the state machine advances.
  useEffect(() => {
    return useCallStore.subscribe((state, prev) => {
      if (state.screenState === "in-call" && prev.screenState !== "in-call") {
        state.startTimer();
      } else if (state.screenState === "ended" && prev.screenState !== "ended") {
        state.stopTimer();
      }
    });
  }, []);

  // Signaling / lifecycle events from the socket server.
  useEffect(() => {
    if (!socket) return;

    const onIncoming = (payload: CallInitiatePayload) => {
      if (!payload?.callId) return;
      const state = useCallStore.getState();
      if (state.screenState !== "idle" || state.incomingCall) return;
      state.setIncomingCall({
        callId: payload.callId,
        conversationId: payload.conversationId,
        type: payload.type,
        caller: payload.caller,
      });
      startRingtone();
    };

    const onAccepted = async ({ callId }: { callId: string }) => {
      const state = useCallStore.getState();
      if (state.activeCallId !== callId || !state.callType) return;
      stopRingtone();
      state.setConnecting();
      try {
        await webrtcRef.current.beginCaller(callId, state.callType);
      } catch {
        toast.error("Couldn't access your camera or microphone.");
        socket.emit(SOCKET_EVENTS.CALL_END, { callId, reason: "ended" });
        useCallStore.getState().setEnded();
        resetSoon();
      }
    };

    const onDeclined = ({ callId }: { callId: string }) => {
      const state = useCallStore.getState();
      if (state.activeCallId !== callId) return;
      stopRingtone();
      webrtcRef.current.stop();
      toast.info("Call declined");
      state.setEnded();
      resetSoon();
    };

    const onCancelled = ({ callId }: { callId: string }) => {
      stopRingtone();
      const state = useCallStore.getState();
      if (state.incomingCall?.callId === callId) {
        state.setIncomingCall(null);
        state.reset();
        return;
      }
      if (state.activeCallId === callId) {
        webrtcRef.current.stop();
        state.setEnded();
        resetSoon();
      }
    };

    const onEnded = ({ callId }: { callId: string }) => {
      stopRingtone();
      const state = useCallStore.getState();
      if (state.incomingCall?.callId === callId) {
        state.setIncomingCall(null);
        state.reset();
        return;
      }
      if (state.activeCallId === callId || state.screenState !== "idle") {
        webrtcRef.current.stop();
        state.setEnded();
        resetSoon();
      }
    };

    const onRingingTimeout = ({ callId }: { callId: string }) => {
      stopRingtone();
      const state = useCallStore.getState();
      if (state.incomingCall?.callId === callId) {
        state.setIncomingCall(null);
        state.reset();
        return;
      }
      if (state.activeCallId === callId) {
        webrtcRef.current.stop();
        state.setEnded();
        resetSoon();
      }
    };

    socket.on(SOCKET_EVENTS.CALL_INITIATE, onIncoming);
    socket.on(SOCKET_EVENTS.CALL_ACCEPT, onAccepted);
    socket.on(SOCKET_EVENTS.CALL_DECLINE, onDeclined);
    socket.on(SOCKET_EVENTS.CALL_CANCEL, onCancelled);
    socket.on(SOCKET_EVENTS.CALL_END, onEnded);
    socket.on(SOCKET_EVENTS.CALL_RINGING_TIMEOUT, onRingingTimeout);
    return () => {
      socket.off(SOCKET_EVENTS.CALL_INITIATE, onIncoming);
      socket.off(SOCKET_EVENTS.CALL_ACCEPT, onAccepted);
      socket.off(SOCKET_EVENTS.CALL_DECLINE, onDeclined);
      socket.off(SOCKET_EVENTS.CALL_CANCEL, onCancelled);
      socket.off(SOCKET_EVENTS.CALL_END, onEnded);
      socket.off(SOCKET_EVENTS.CALL_RINGING_TIMEOUT, onRingingTimeout);
    };
  }, [socket, resetSoon]);

  useEffect(
    () => () => {
      stopRingtone();
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
    },
    [],
  );

  const startCall = useCallback(
    (input: StartCallInput) => {
      void (async () => {
        const state = useCallStore.getState();
        if (state.screenState !== "idle") {
          toast.info("You're already on a call");
          return;
        }
        if (state.incomingCall) {
          toast.info("You have an incoming call");
          return;
        }

        let conversationId = input.conversationId;
        try {
          if (!conversationId) {
            const result = await apiPost<{ conversation: ConversationDTO }>(
              "/api/conversations",
              { userId: input.remoteUser.id },
            );
            conversationId = result.conversation.id;
          }
        } catch {
          toast.error(`Can't call ${input.remoteUser.name}`);
          return;
        }

        try {
          const ack = await emit<{
            ok: boolean;
            callId?: string;
            error?: string;
          }>(SOCKET_EVENTS.CALL_INITIATE, {
            conversationId,
            calleeId: input.remoteUser.id,
            type: input.type,
          });
          if (!ack?.ok || !ack.callId) {
            if (ack?.error === "USER_OFFLINE") {
              toast.info(`${input.remoteUser.name} is offline`);
            } else if (ack?.error === "BUSY") {
              toast.info("They're on another call");
            } else if (ack?.error === "BLOCKED") {
              toast.error("You can't call this user");
            } else {
              toast.error("Couldn't place the call");
            }
            return;
          }

          useCallStore
            .getState()
            .startDialing(ack.callId, conversationId, input.type, input.remoteUser);
          if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
          ringTimerRef.current = setTimeout(() => {
            ringTimerRef.current = null;
            const current = useCallStore.getState();
            if (
              current.activeCallId === ack.callId &&
              current.screenState === "dialing"
            ) {
              current.setRinging();
            }
          }, 1200);
        } catch {
          toast.error("Couldn't place the call");
        }
      })();
    },
    [emit],
  );

  const acceptIncoming = useCallback(() => {
    void (async () => {
      const state = useCallStore.getState();
      const incoming = state.incomingCall;
      if (!incoming || !socket) return;
      stopRingtone();
      state.setIncomingCall(null);
      state.startDialing(
        incoming.callId,
        incoming.conversationId,
        incoming.type,
        incoming.caller,
      );
      state.setConnecting();

      try {
        const ack = await emit<{ ok: boolean }>(SOCKET_EVENTS.CALL_ACCEPT, {
          callId: incoming.callId,
        });
        if (!ack?.ok) throw new Error("accept failed");
      } catch {
        toast.error("Couldn't answer the call");
        useCallStore.getState().reset();
        return;
      }

      try {
        await webrtcRef.current.beginCallee(incoming.callId, incoming.type);
      } catch {
        toast.error("Couldn't access your camera or microphone.");
        socket.emit(SOCKET_EVENTS.CALL_END, {
          callId: incoming.callId,
          reason: "ended",
        });
        useCallStore.getState().setEnded();
        resetSoon();
      }
    })();
  }, [emit, socket, resetSoon]);

  const declineIncoming = useCallback(() => {
    const incoming = useCallStore.getState().incomingCall;
    if (!incoming) return;
    stopRingtone();
    socket?.emit(SOCKET_EVENTS.CALL_DECLINE, { callId: incoming.callId });
    useCallStore.getState().reset();
  }, [socket]);

  const endCall = useCallback(() => {
    const state = useCallStore.getState();
    stopRingtone();
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (state.incomingCall) {
      state.setIncomingCall(null);
      state.reset();
      return;
    }
    const callId = state.activeCallId;
    if (callId && socket) {
      const beforeAnswer =
        state.screenState === "dialing" || state.screenState === "ringing";
      if (beforeAnswer) {
        socket.emit(SOCKET_EVENTS.CALL_CANCEL, { callId });
      } else {
        socket.emit(SOCKET_EVENTS.CALL_END, { callId, reason: "ended" });
      }
    }
    webrtcRef.current.stop();
    state.setEnded();
    resetSoon();
  }, [socket, resetSoon]);

  const toggleMic = useCallback((on: boolean) => {
    useCallStore.getState().setMic(on);
    webrtcRef.current.toggleMic(on);
  }, []);

  const toggleCam = useCallback((on: boolean) => {
    useCallStore.getState().setCam(on);
    webrtcRef.current.toggleCam(on);
  }, []);

  const flipCamera = useCallback(() => {
    void webrtcRef.current.flipCamera();
  }, []);

  const value = useMemo<CallContextValue>(
    () => ({
      startCall,
      acceptIncoming,
      declineIncoming,
      endCall,
      localStream: webrtc.localStream,
      remoteStream: webrtc.remoteStream,
      remoteMicOn: webrtc.remoteMicOn,
      remoteCamOn: webrtc.remoteCamOn,
      toggleMic,
      toggleCam,
      flipCamera,
    }),
    [
      startCall,
      acceptIncoming,
      declineIncoming,
      endCall,
      webrtc.localStream,
      webrtc.remoteStream,
      webrtc.remoteMicOn,
      webrtc.remoteCamOn,
      toggleMic,
      toggleCam,
      flipCamera,
    ],
  );

  // The call screen returns null while idle, so only mount it once a call
  // is in progress — this keeps its chunk out of the initial bundle.
  const callActive = useCallStore((state) => state.screenState !== "idle");

  return (
    <CallContext.Provider value={value}>
      {children}
      <IncomingCallModal />
      {callActive && <CallScreen />}
    </CallContext.Provider>
  );
}
