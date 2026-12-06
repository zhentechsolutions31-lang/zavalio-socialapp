// Central place for shared constants (docs/05-API-SPEC.md, docs/04-DATABASE-SCHEMA.md)

export const PAGINATION = {
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50,
} as const;

export const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
export const USERNAME_RULES = {
  min: 3,
  max: 30,
  pattern: /^[a-z0-9._]+$/,
  cannotStartOrEndWithDot: true,
} as const;

export const CAPTION_MAX = 2200;
export const BIO_MAX = 150;
export const MEDIA_LIMITS = {
  MAX_IMAGES_PER_POST: 10,
  POST_VIDEO_MAX_BYTES: 100 * 1024 * 1024, // 100MB
  POST_IMAGE_MAX_BYTES: 10 * 1024 * 1024, // 10MB
  AVATAR_MAX_BYTES: 5 * 1024 * 1024, // 5MB
  CHAT_FILE_MAX_BYTES: 25 * 1024 * 1024, // 25MB
  VOICE_NOTE_MAX_BYTES: 5 * 1024 * 1024, // 5MB
} as const;

export const SOCKET_EVENTS = {
  // Client → Server
  MESSAGE_SEND: "message:send",
  MESSAGE_EDIT: "message:edit",
  MESSAGE_DELETE: "message:delete",
  MESSAGE_REACT: "message:react",
  MESSAGE_FORWARD: "message:forward",
  MESSAGE_READ: "message:read",
  MESSAGE_ACK_DELIVERED: "message:ack-delivered",
  TYPING_START: "typing:start",
  TYPING_STOP: "typing:stop",
  CHAT_OPEN: "chat:open",
  CHAT_CLOSE: "chat:close",
  CONVERSATION_JOIN: "conversation:join",
  PRESENCE_QUERY: "presence:query",
  // Server → Client
  MESSAGE_NEW: "message:new",
  MESSAGE_UPDATED: "message:updated",
  MESSAGE_REACTION: "message:reaction",
  MESSAGE_SEEN: "message:seen",
  MESSAGE_DELIVERED: "message:delivered",
  MESSAGE_DELETED_FOR_ME: "message:deleted-for-me",
  TYPING_UPDATE: "typing:update",
  PRESENCE_UPDATE: "presence:update",
  CHATLIST_UPDATE: "chatlist:update",
  CHATLIST_REFRESH: "chatlist:refresh",
  CONVERSATION_UPDATED: "conversation:updated",
  CONVERSATION_REMOVED: "conversation:removed",
  CONVERSATION_MEMBERSHIP: "conversation:membership",
  NOTIFICATION_NEW: "notification:new",
  NOTIFICATION_COUNT: "notification:count",
  // Call events (docs/07-WEBRTC-CALLS.md)
  CALL_INITIATE: "call:initiate",
  CALL_ACCEPT: "call:accept",
  CALL_DECLINE: "call:decline",
  CALL_BUSY: "call:busy",
  CALL_END: "call:end",
  CALL_CANCEL: "call:cancel",
  CALL_OFFER: "call:offer",
  CALL_ANSWER: "call:answer",
  CALL_ICE_CANDIDATE: "call:ice-candidate",
  CALL_MEDIA_TOGGLE: "call:media-toggle",
  CALL_RINGING_TIMEOUT: "call:ringing-timeout",
} as const;

export const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  ...(process.env.NEXT_PUBLIC_TURN_URL
    ? [
        {
          urls: process.env.NEXT_PUBLIC_TURN_URL,
          username: process.env.NEXT_PUBLIC_TURN_USERNAME,
          credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
        },
      ]
    : []),
];

export const GROUP_MAX_MEMBERS = 50;
export const MESSAGE_EDIT_WINDOW_MIN = 15;
export const MESSAGE_DELETE_FOR_EVERYONE_WINDOW_MIN = 60;
export const CALL_RINGING_TIMEOUT_SEC = 45;
export const MESSAGE_RATE_LIMIT = { max: 10, windowMs: 5000 };
export const AUTH_RATE_LIMIT = { max: 10, windowMs: 60_000 };
export const CONTENT_RATE_LIMIT = { max: 30, windowMs: 60_000 };
export const TYPING_AUTO_STOP_MS = 3000;
