# PHASE 5 — Audio & Video Calls (WebRTC)

**Goal:** 1-to-1 audio/video calling with full call UI, signaling via Socket.IO, call logs in chat, and a call-history tab.

**Read first:** `docs/07-WEBRTC-CALLS.md` (all of it), `docs/06-SOCKET-EVENTS.md` (rooms), `docs/05-API-SPEC.md` (Calls).

## Tasks

### Socket server
- [x] Call handlers: `call:initiate` (create Call row RINGING; if callee offline → MISSED + CALL_LOG message + MISSED_CALL notification, ack caller `USER_OFFLINE`; if callee busy → BUSY), `call:accept`, `call:decline`, `call:cancel`, `call:end`, `call:offer`, `call:answer`, `call:ice-candidate`, `call:media-toggle` — all validated against the Call row's caller/callee
- [x] 45-second ringing timeout per call (server timer → MISSED, notify both sides)
- [x] Disconnect handling: if a party's last socket drops mid-call, 10s grace, then end the call (ENDED, reason network)
- [x] On any call finish: update Call row (status, startedAt/endedAt/durationSec) and insert the `CALL_LOG` message into the conversation + broadcast `message:new` + `chatlist:update`

### Client
- [x] `useWebRTC` hook: RTCPeerConnection lifecycle, getUserMedia (audio/video constraints), local/remote stream refs, ICE candidate exchange, ICE-restart on `disconnected`, clean teardown; ICE servers from env (STUN default + optional TURN)
- [x] Zustand `useCallStore`: call state machine (idle, dialing, ringing-out, ringing-in, connecting, in-call, ending), call data, mic/cam state, call timer
- [x] Global `IncomingCallModal` (mounted in the `(main)` layout): full-screen per `docs/07 §4`, ringtone loop (synthesized via Web Audio — no binary asset needed), Accept/Decline; works on any authenticated page
- [x] `CallScreen` overlay: remote video full-screen (or avatar + pulse for audio), self PiP (draggable on desktop), controls (mute, camera toggle, speaker toggle, flip camera, end), state labels (Calling…, Ringing…, Connecting…, timer, Reconnecting…), "camera off" remote state from `call:media-toggle`
- [x] Entry points: chat header audio/video buttons, profile page call buttons, call-log message tap = call back, Calls tab call-back button
- [x] Permission handling: catch `getUserMedia` errors → friendly message (denied camera only → falls back to audio-only and notifies the peer; denied both → error + close)
- [x] Calls tab (`/calls`): history from `GET /api/calls` — rows with avatar, name, direction/status icon (incoming green, outgoing, missed red), type icon, time, duration; delete-entry support (`hiddenForCaller`/`hiddenForCallee` columns + `DELETE /api/calls/[id]`)
- [x] Prevent duplicate calls: while already in a call, call buttons are disabled and `startCall` guards against a second call

## Acceptance Criteria

- [ ] Audio call and video call both connect between two devices on different networks (or two browsers + a phone on mobile data) with clear media — _manual verification_
- [ ] Decline → caller sees "Declined", chat shows the call-log entry; Cancel before answer → callee's phone stops ringing, log shows missed/no-answer correctly on each side — _manual verification_
- [ ] 45s no-answer → MISSED on both sides + MISSED_CALL notification for the callee — _manual verification_
- [ ] Busy: while A↔B are in a call, C calling B gets "Busy"; B sees nothing disruptive; C's chat gets a log entry — _manual verification_
- [ ] Offline callee: caller is told immediately; callee later sees missed-call log + notification — _manual verification_
- [ ] Mute and camera-off reflect on the remote side (avatar state) within ~1s; flip camera works on a phone — _manual verification_
- [ ] Completed call shows correct duration in chat log and in Calls tab; ending from either side closes both UIs cleanly (no stuck overlay, camera/mic lights off) — _manual verification_
- [x] `npm run build` passes in both projects
