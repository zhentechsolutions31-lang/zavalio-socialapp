"use client";

import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

async function fetchSocketToken(): Promise<string> {
  const res = await fetch("/api/socket-token", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to get socket token");
  const data = (await res.json()) as { token: string };
  if (!data.token) throw new Error("Socket token was empty");
  return data.token;
}

/** Retry short-lived token retrieval before letting Socket.IO apply its backoff. */
async function fetchSocketTokenWithRetry(): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await fetchSocketToken();
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 400 * 2 ** attempt),
        );
      }
    }
  }
  throw lastError;
}

function authenticate(callback: (data: object) => void): void {
  // Socket.IO invokes auth for every handshake, including reconnects. Fetching
  // here prevents an expired JWT from trapping the client in reconnect loops.
  void fetchSocketTokenWithRetry()
    .then((token) => callback({ token }))
    .catch(() => callback({ token: "" }));
}

/** Returns the shared socket instance, creating and connecting it if needed. */
export async function getSocket(): Promise<Socket> {
  if (socket?.connected) return socket;

  if (!socket) {
    socket = io(SOCKET_URL, {
      auth: authenticate,
      transports: ["websocket"],
      autoConnect: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      reconnectionAttempts: Infinity,
    });
  } else if (!socket.active) {
    socket.connect();
  }

  return socket;
}

/** Disconnect and tear down the singleton (call on sign-out). */
export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function getSocketSync(): Socket | null {
  return socket;
}
