"use client";

import { create } from "zustand";
import type { CallType, UserDTO } from "@/src/types";

export type CallScreenState =
  | "idle"
  | "dialing"
  | "ringing"
  | "connecting"
  | "in-call"
  | "reconnecting"
  | "ended";

interface IncomingCall {
  callId: string;
  conversationId: string;
  type: CallType;
  caller: UserDTO;
}

interface CallState {
  screenState: CallScreenState;
  activeCallId: string | null;
  conversationId: string | null;
  callType: CallType | null;
  remoteUser: UserDTO | null;

  micOn: boolean;
  camOn: boolean;
  speakerOn: boolean;

  durationSec: number;
  timerHandle: ReturnType<typeof setInterval> | null;

  incomingCall: IncomingCall | null;

  // actions
  setIncomingCall: (call: IncomingCall | null) => void;
  startDialing: (callId: string, conversationId: string, type: CallType, remoteUser: UserDTO) => void;
  setRinging: () => void;
  setConnecting: () => void;
  setInCall: () => void;
  setReconnecting: () => void;
  setEnded: () => void;
  setMic: (on: boolean) => void;
  setCam: (on: boolean) => void;
  setSpeaker: (on: boolean) => void;
  startTimer: () => void;
  stopTimer: () => void;
  reset: () => void;
}

export const useCallStore = create<CallState>((set, get) => ({
  screenState: "idle",
  activeCallId: null,
  conversationId: null,
  callType: null,
  remoteUser: null,
  micOn: true,
  camOn: true,
  speakerOn: true,
  durationSec: 0,
  timerHandle: null,
  incomingCall: null,

  setIncomingCall: (call) => set({ incomingCall: call }),

  startDialing: (callId, conversationId, type, remoteUser) =>
    set({ screenState: "dialing", activeCallId: callId, conversationId, callType: type, remoteUser }),

  setRinging: () => set({ screenState: "ringing" }),
  setConnecting: () => set({ screenState: "connecting" }),
  setInCall: () => set({ screenState: "in-call" }),
  setReconnecting: () => set({ screenState: "reconnecting" }),
  setEnded: () => {
    get().stopTimer();
    set({ screenState: "ended" });
  },

  setMic: (on) => set({ micOn: on }),
  setCam: (on) => set({ camOn: on }),
  setSpeaker: (on) => set({ speakerOn: on }),

  startTimer: () => {
    const handle = setInterval(
      () => set((s) => ({ durationSec: s.durationSec + 1 })),
      1000,
    );
    set({ timerHandle: handle, durationSec: 0 });
  },

  stopTimer: () => {
    const { timerHandle } = get();
    if (timerHandle) {
      clearInterval(timerHandle);
      set({ timerHandle: null });
    }
  },

  reset: () => {
    get().stopTimer();
    set({
      screenState: "idle",
      activeCallId: null,
      conversationId: null,
      callType: null,
      remoteUser: null,
      micOn: true,
      camOn: true,
      speakerOn: true,
      durationSec: 0,
      incomingCall: null,
    });
  },
}));
