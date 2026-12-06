# 07 — Audio & Video Calls (WebRTC + Socket.IO Signaling)

Calls are **1-to-1 only** in v1. Media flows peer-to-peer via WebRTC; Socket.IO carries only signaling. The socket server creates/updates `Call` rows and writes a `CALL_LOG` message into the conversation when a call ends (any outcome).

## 1. Prerequisites

- `getUserMedia` requires a secure context: HTTPS in production (localhost is fine in dev).
- ICE servers (env-configurable):
```json
[{ "urls": "stun:stun.l.google.com:19302" },
 { "urls": "turn:<TURN_HOST>:3478", "username": "<TURN_USER>", "credential": "<TURN_PASS>" }]
```
STUN alone works on most home networks; a TURN server (coturn self-hosted, or Twilio/Metered) is required for reliable calls across strict NATs/mobile carriers.

## 2. Call Signaling Events

All call events are sent to the callee's personal room `user:{calleeId}` / caller's `user:{callerId}`.

| Event | Direction | Payload |
|---|---|---|
| `call:initiate` | caller → server → callee | `{ callId, conversationId, type: "AUDIO" \| "VIDEO", caller: UserDTO }` — server creates Call row (status RINGING) first, generates callId, then forwards |
| `call:accept` | callee → server → caller | `{ callId }` — server sets status ONGOING, startedAt |
| `call:decline` | callee → server → caller | `{ callId }` — status DECLINED |
| `call:busy` | server → caller | `{ callId }` — server auto-replies when callee already has an active call; status BUSY |
| `call:end` | either → server → other | `{ callId, reason?: "ended" \| "network" }` — status ENDED, endedAt, durationSec |
| `call:cancel` | caller → server → callee | `{ callId }` — caller hung up before accept; if callee never saw it → status MISSED, else CANCELLED |
| `call:offer` | caller → callee | `{ callId, sdp }` (RTCSessionDescription) |
| `call:answer` | callee → caller | `{ callId, sdp }` |
| `call:ice-candidate` | both ways | `{ callId, candidate }` |
| `call:media-toggle` | both ways | `{ callId, micOn: boolean, camOn: boolean }` — so the other side can show "camera off" avatar state |
| `call:ringing-timeout` | server → both | After 45s unanswered: server ends call, status MISSED |

Server validates every call event: the sender must be the call's caller or callee.

## 3. Call Flow (sequence)

```
Caller                                   Server                              Callee
  │  call:initiate (type VIDEO)            │                                   │
  │ ─────────────────────────────────────► │  insert Call (RINGING)            │
  │                                        │  emit call:initiate ─────────────►│  incoming UI + ringtone
  │                                        │                                   │  user taps Accept
  │                                        │ ◄───────────── call:accept ───────│
  │  (status ONGOING)                      │                                   │
  │  create RTCPeerConnection,             │                                   │  create RTCPeerConnection
  │  getUserMedia, createOffer             │                                   │
  │  call:offer (sdp) ───────────────────► │ ─────────────────────────────────►│  setRemote, createAnswer
  │                                        │ ◄─────────────── call:answer ─────│
  │  setRemote ◄── call:answer ─────────── │                                   │
  │ ◄═══════════════ ICE candidates exchanged both ways ═════════════════════►│
  │ ◄═══════════════════════ P2P audio/video media ══════════════════════════►│
  │  either side: call:end ──────────────► │  update Call (ENDED, duration)    │
  │                                        │  insert CALL_LOG message in chat  │
  │ ◄──────────── message:new (CALL_LOG) ─ │ ───────────── message:new ───────►│
```

- Caller creates the offer **after** `call:accept` is received (avoids wasted offers on declined calls).
- Ringtone: loop an `<audio>` element on the callee side while RINGING; stop on accept/decline/timeout. Caller hears a "ringing…" state UI (optional ringback tone).
- If the callee is offline (no socket): `call:initiate` ack returns `{ ok:false, error:"USER_OFFLINE" }`; server records status MISSED and writes the CALL_LOG message + a MISSED_CALL notification, so the callee sees it later.

## 4. Call UI States (must implement all)

| State | Caller sees | Callee sees |
|---|---|---|
| dialing | Full-screen: callee avatar/name, "Calling…", end button | — |
| ringing | "Ringing…" | Full-screen incoming UI: avatar, name, "Incoming video call", Accept (green) / Decline (red) buttons, ringtone |
| connecting | "Connecting…" after accept, local video preview visible | Same |
| in-call | Timer (mm:ss), remote video full-screen, self-view PiP (small, corner, draggable on desktop), controls row | Same |
| reconnecting | "Reconnecting…" banner when ICE state = disconnected (auto-retry ICE restart once) | Same |
| ended | "Call ended · 03:24" summary for 2s → back to chat | Same |

**Controls (in-call):** mute/unmute mic, camera on/off (video calls), speaker on/off (audio mode on mobile browsers — best effort), flip camera (mobile, when >1 camera), end call (red). Also: minimize button on desktop → floating mini call window while browsing the app (P2, optional).

**Audio-only calls:** show avatar with pulsing rings animation instead of video; self-view hidden.

## 5. Call Log Messages in Chat

`Message.type = CALL_LOG` with `body` formatted by the client from call data stored in the message (store a JSON string in body: `{ callId, callType, status, durationSec }`):
- Completed: "📞 Video call · 03:24" (icon depends on type)
- Missed (for callee): "Missed audio call" in red
- Declined: "Call declined"
- Outgoing unanswered: "No answer"
Tapping a call-log message calls the user back (same type).

## 6. Edge Cases

- Both users call each other simultaneously: the user whose `call:initiate` reached the server second gets `call:busy` — plus a UI hint "You're both calling — wait for their call" and their incoming-call UI (from the first call) stays.
- Tab close / socket disconnect mid-call: server treats as `call:end` (reason network) after a 10s grace period (reconnect window).
- Permission denied (camera/mic): show clear error with instructions; fall back to audio-only offer if only camera is denied.
- Switch camera/mic device mid-call: use `replaceTrack` (no renegotiation needed for same-kind track swap).

## 7. Testing Checklist

- Two browsers (or browser + phone) on different networks complete audio + video calls.
- Decline, cancel, 45s timeout, busy, and offline-callee paths each produce the correct Call row status and CALL_LOG message.
- Mute/camera toggles reflect on the remote side within 1s (`call:media-toggle`).
