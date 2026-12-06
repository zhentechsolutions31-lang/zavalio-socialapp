import "server-only";

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET;

/** Best-effort server-to-socket event delivery after a database transaction commits. */
export function emitSocketEvent(
  room: string,
  event: string,
  payload: unknown,
): void {
  if (!INTERNAL_API_SECRET) return;
  void fetch(`${SOCKET_URL}/internal/emit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_API_SECRET,
    },
    body: JSON.stringify({ room, event, payload }),
  }).catch(() => {
    // REST mutations remain durable when the socket server is unavailable.
  });
}
