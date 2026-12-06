import { Server, Socket } from "socket.io";
export declare const onlineUsers: Map<string, Set<string>>;
export declare function registerPresenceHandlers(io: Server, socket: Socket): void;
export declare function isOnline(userId: string): boolean;
