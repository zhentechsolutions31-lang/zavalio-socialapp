import { Server, Socket } from "socket.io";
export declare function registerNotificationHandlers(io: Server, socket: Socket): void;
export declare function emitNotificationCount(io: Server, userId: string): Promise<void>;
/** Called by the internal HTTP endpoint to emit a notification to a user's personal room. */
export declare function emitNotification(io: Server, notificationId: string): Promise<void>;
