import { Server, Socket } from "socket.io";
export { toMessageDTO } from "../lib/chat";
export declare function registerChatHandlers(io: Server, socket: Socket): void;
/** Check whether any of the user's sockets currently has this chat open. */
export declare function isChatOpenAnywhere(userId: string, io: Server, conversationId: string): boolean;
