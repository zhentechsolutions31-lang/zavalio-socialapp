import type { CallStatus, CallType } from "@/src/types";

// Helpers for rendering call state and CALL_LOG chat messages (docs/07 §4-5).

export interface CallLogData {
  callId: string;
  callType: CallType;
  status: CallStatus;
  durationSec: number | null;
}

/** Parses the JSON body stored on a CALL_LOG message. */
export function parseCallLog(body: string | null): CallLogData | null {
  if (!body) return null;
  try {
    const data = JSON.parse(body) as Partial<CallLogData>;
    if (!data || typeof data !== "object" || !data.callType || !data.status) {
      return null;
    }
    return {
      callId: data.callId ?? "",
      callType: data.callType,
      status: data.status,
      durationSec: data.durationSec ?? null,
    };
  } catch {
    return null;
  }
}

/** mm:ss (or h:mm:ss for calls over an hour). */
export function formatDuration(sec: number | null | undefined): string {
  const total = Math.max(0, Math.floor(sec ?? 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const base = `${minutes}:${String(seconds).padStart(2, "0")}`;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` : base;
}

/**
 * Human label for a call-log entry. `outgoing` is true when the viewer placed
 * the call (message.senderId === viewerId).
 */
export function callLogLabel(
  data: CallLogData,
  outgoing: boolean,
): { text: string; missed: boolean } {
  const kind = data.callType === "VIDEO" ? "Video" : "Audio";
  switch (data.status) {
    case "ENDED":
    case "ONGOING":
      return { text: `${kind} call · ${formatDuration(data.durationSec)}`, missed: false };
    case "MISSED":
      return outgoing
        ? { text: "No answer", missed: false }
        : { text: `Missed ${kind.toLowerCase()} call`, missed: true };
    case "DECLINED":
      return { text: outgoing ? "Call declined" : "Declined call", missed: false };
    case "CANCELLED":
      return { text: "Cancelled call", missed: false };
    case "BUSY":
      return { text: "Line busy", missed: false };
    default:
      return { text: `${kind} call`, missed: false };
  }
}
