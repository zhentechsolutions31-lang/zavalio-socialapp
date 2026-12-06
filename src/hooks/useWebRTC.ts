"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { ICE_SERVERS, SOCKET_EVENTS } from "@/src/lib/constants";
import { useCallStore } from "@/src/store/useCallStore";
import type { CallType } from "@/src/types";

const { CALL_OFFER, CALL_ANSWER, CALL_ICE_CANDIDATE, CALL_MEDIA_TOGGLE } =
  SOCKET_EVENTS;

export interface UseWebRTCResult {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteMicOn: boolean;
  remoteCamOn: boolean;
  beginCaller: (callId: string, type: CallType) => Promise<void>;
  beginCallee: (callId: string, type: CallType) => Promise<void>;
  stop: () => void;
  toggleMic: (on: boolean) => void;
  toggleCam: (on: boolean) => void;
  flipCamera: () => Promise<void>;
}

async function getLocalMedia(type: CallType): Promise<MediaStream> {
  const video =
    type === "VIDEO"
      ? { facingMode: "user" as const, width: { ideal: 1280 }, height: { ideal: 720 } }
      : false;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video });
  } catch (error) {
    // Camera denied/unavailable but the mic may still work → audio-only fallback.
    if (type === "VIDEO") {
      return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    throw error;
  }
}

/**
 * Owns the RTCPeerConnection lifecycle and WebRTC signaling for a single
 * 1-to-1 call. Media flows peer-to-peer; signaling goes through the socket.
 */
export function useWebRTC(socket: Socket | null): UseWebRTCResult {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);

  const socketRef = useRef<Socket | null>(socket);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callIdRef = useRef<string | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const pendingOffer = useRef<{
    callId: string;
    sdp: RTCSessionDescriptionInit;
  } | null>(null);
  const restartingRef = useRef(false);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  const emit = useCallback((event: string, payload: unknown) => {
    socketRef.current?.emit(event, payload);
  }, []);

  const flushCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    const buffered = pendingCandidates.current;
    pendingCandidates.current = [];
    for (const candidate of buffered) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore candidates that arrive after the connection is torn down.
      }
    }
  }, []);

  const teardown = useCallback(() => {
    const pc = pcRef.current;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.oniceconnectionstatechange = null;
      pc.close();
    }
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    pendingCandidates.current = [];
    pendingOffer.current = null;
    restartingRef.current = false;
    callIdRef.current = null;
  }, []);

  const stop = useCallback(() => teardown(), [teardown]);

  const createPeerConnection = useCallback(
    (type: CallType) => {
      const pc = new RTCPeerConnection({
        iceServers: ICE_SERVERS as RTCIceServer[],
      });

      pc.onicecandidate = (event) => {
        if (event.candidate && callIdRef.current) {
          emit(CALL_ICE_CANDIDATE, {
            callId: callIdRef.current,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStream(stream);
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === "connected" || state === "completed") {
          restartingRef.current = false;
          useCallStore.getState().setInCall();
        } else if (state === "disconnected") {
          useCallStore.getState().setReconnecting();
          if (!restartingRef.current && type === "VIDEO") {
            restartingRef.current = true;
            void pc.restartIce();
          }
        } else if (state === "failed") {
          useCallStore.getState().setReconnecting();
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [emit],
  );

  const notifyIfAudioOnly = useCallback(
    (callId: string, type: CallType, stream: MediaStream) => {
      if (type === "VIDEO" && stream.getVideoTracks().length === 0) {
        useCallStore.getState().setCam(false);
        emit(CALL_MEDIA_TOGGLE, { callId, micOn: true, camOn: false });
      }
    },
    [emit],
  );

  const beginCaller = useCallback(
    async (callId: string, type: CallType) => {
      teardown();
      callIdRef.current = callId;
      const stream = await getLocalMedia(type);
      localStreamRef.current = stream;
      setLocalStream(stream);
      notifyIfAudioOnly(callId, type, stream);
      const pc = createPeerConnection(type);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      emit(CALL_OFFER, { callId, sdp: pc.localDescription });
    },
    [createPeerConnection, emit, notifyIfAudioOnly, teardown],
  );

  const beginCallee = useCallback(
    async (callId: string, type: CallType) => {
      // The caller's offer (and its ICE candidates) may have been buffered
      // before we ran — e.g. it arrived right after CALL_ACCEPT but before
      // getUserMedia even started. Preserve those across teardown so the call
      // can still be answered instead of silently dropping the offer.
      const bufferedOffer =
        pendingOffer.current?.callId === callId ? pendingOffer.current : null;
      const bufferedCandidates = pendingCandidates.current;
      teardown();
      pendingOffer.current = bufferedOffer;
      pendingCandidates.current = bufferedCandidates;
      callIdRef.current = callId;
      const stream = await getLocalMedia(type);
      localStreamRef.current = stream;
      setLocalStream(stream);
      notifyIfAudioOnly(callId, type, stream);
      const pc = createPeerConnection(type);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      // The offer may also have arrived while getUserMedia was resolving.
      if (pendingOffer.current) {
        const { sdp } = pendingOffer.current;
        pendingOffer.current = null;
        await pc.setRemoteDescription(sdp);
        await flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        emit(CALL_ANSWER, { callId, sdp: pc.localDescription });
      }
    },
    [createPeerConnection, emit, flushCandidates, notifyIfAudioOnly, teardown],
  );

  const toggleMic = useCallback(
    (on: boolean) => {
      localStreamRef.current
        ?.getAudioTracks()
        .forEach((track) => (track.enabled = on));
      const callId = callIdRef.current;
      if (callId) {
        emit(CALL_MEDIA_TOGGLE, {
          callId,
          micOn: on,
          camOn: useCallStore.getState().camOn,
        });
      }
    },
    [emit],
  );

  const toggleCam = useCallback(
    (on: boolean) => {
      localStreamRef.current
        ?.getVideoTracks()
        .forEach((track) => (track.enabled = on));
      const callId = callIdRef.current;
      if (callId) {
        emit(CALL_MEDIA_TOGGLE, {
          callId,
          micOn: useCallStore.getState().micOn,
          camOn: on,
        });
      }
    },
    [emit],
  );

  const flipCamera = useCallback(async () => {
    const pc = pcRef.current;
    const stream = localStreamRef.current;
    if (!pc || !stream || !callIdRef.current) return;
    const currentTrack = stream.getVideoTracks()[0];
    if (!currentTrack) return;
    const facing = currentTrack.getSettings().facingMode;
    const nextFacing = facing === "environment" ? "user" : "environment";
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const [newTrack] = fresh.getVideoTracks();
      if (!newTrack) return;
      const sender = pc
        .getSenders()
        .find((item) => item.track?.kind === "video");
      await sender?.replaceTrack(newTrack);
      currentTrack.stop();
      stream.removeTrack(currentTrack);
      stream.addTrack(newTrack);
      newTrack.enabled = useCallStore.getState().camOn;
      setLocalStream(new MediaStream(stream.getTracks()));
    } catch {
      // Device switch is best-effort; keep the existing track on failure.
    }
  }, []);

  useEffect(() => {
    if (!socket) return;

    const onOffer = async (payload: {
      callId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (!payload?.sdp) return;
      const pc = pcRef.current;
      if (!pc || callIdRef.current !== payload.callId) {
        pendingOffer.current = { callId: payload.callId, sdp: payload.sdp };
        return;
      }
      await pc.setRemoteDescription(payload.sdp);
      await flushCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      emit(CALL_ANSWER, { callId: payload.callId, sdp: pc.localDescription });
    };

    const onAnswer = async (payload: {
      callId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      const pc = pcRef.current;
      if (!pc || !payload?.sdp) return;
      try {
        await pc.setRemoteDescription(payload.sdp);
        await flushCandidates();
      } catch {
        // Stale answer from a previous call.
      }
    };

    const onCandidate = async (payload: {
      callId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (!payload?.candidate) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(payload.candidate);
        } catch {
          // Ignore late candidates.
        }
      } else {
        pendingCandidates.current.push(payload.candidate);
      }
    };

    const onMediaToggle = (payload: { micOn: boolean; camOn: boolean }) => {
      setRemoteMicOn(payload.micOn);
      setRemoteCamOn(payload.camOn);
    };

    socket.on(CALL_OFFER, onOffer);
    socket.on(CALL_ANSWER, onAnswer);
    socket.on(CALL_ICE_CANDIDATE, onCandidate);
    socket.on(CALL_MEDIA_TOGGLE, onMediaToggle);
    return () => {
      socket.off(CALL_OFFER, onOffer);
      socket.off(CALL_ANSWER, onAnswer);
      socket.off(CALL_ICE_CANDIDATE, onCandidate);
      socket.off(CALL_MEDIA_TOGGLE, onMediaToggle);
    };
  }, [socket, emit, flushCandidates]);

  useEffect(() => () => teardown(), [teardown]);

  return {
    localStream,
    remoteStream,
    remoteMicOn,
    remoteCamOn,
    beginCaller,
    beginCallee,
    stop,
    toggleMic,
    toggleCam,
    flipCamera,
  };
}
