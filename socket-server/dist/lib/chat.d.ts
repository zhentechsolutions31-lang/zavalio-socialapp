import type { Prisma } from "@prisma/client";
import type { Server } from "socket.io";
export declare const chatUserSelect: {
    id: true;
    name: true;
    username: true;
    avatarUrl: true;
    isPrivate: true;
    isDeactivated: true;
    whoCanMessage: true;
};
export declare const messageInclude: {
    replyTo: {
        select: {
            id: true;
            body: true;
            createdAt: true;
            deletedForEveryoneAt: true;
            deletedFor: {
                select: {
                    userId: true;
                };
            };
            sender: {
                select: {
                    name: true;
                };
            };
        };
    };
    forwardedFrom: {
        select: {
            id: true;
            createdAt: true;
            deletedForEveryoneAt: true;
            deletedFor: {
                select: {
                    userId: true;
                };
            };
            sender: {
                select: {
                    name: true;
                };
            };
        };
    };
    sharedPost: {
        select: {
            id: true;
            caption: true;
            author: {
                select: {
                    id: true;
                    name: true;
                    username: true;
                    avatarUrl: true;
                    isPrivate: true;
                    isDeactivated: true;
                    whoCanMessage: true;
                };
            };
            media: {
                select: {
                    url: true;
                };
                orderBy: {
                    position: "asc";
                };
                take: number;
            };
        };
    };
    reactions: {
        select: {
            emoji: true;
            userId: true;
        };
        orderBy: {
            createdAt: "asc";
        };
    };
    reads: {
        select: {
            userId: true;
        };
    };
};
export type ChatMessage = Prisma.MessageGetPayload<{
    include: typeof messageInclude;
}>;
export interface MessageDTO {
    id: string;
    conversationId: string;
    senderId: string;
    type: string;
    body: string | null;
    mediaUrl: string | null;
    mediaName: string | null;
    mediaSize: number | null;
    mediaDuration: number | null;
    replyTo: {
        id: string;
        body: string | null;
        senderName: string;
    } | null;
    forwardedFrom: {
        id: string;
        senderName: string;
    } | null;
    sharedPost: {
        id: string;
        caption: string | null;
        thumbnailUrl: string | null;
        author: {
            id: string;
            name: string;
            username: string;
            avatarUrl: string | null;
            isPrivate: boolean;
            followersCount: number;
            followingCount: number;
            postsCount: number;
        };
    } | null;
    reactions: {
        emoji: string;
        count: number;
        userIds: string[];
    }[];
    seenBy: string[];
    isEdited: boolean;
    deletedForEveryone: boolean;
    clientTempId: string | null;
    createdAt: string;
    editedAt: string | null;
}
export declare function lockConversation(tx: Prisma.TransactionClient, conversationId: string): Promise<void>;
export declare function lockUserPair(tx: Prisma.TransactionClient, firstUserId: string, secondUserId: string): Promise<void>;
declare const conversationAccessInclude: {
    participants: {
        where: {
            leftAt: null;
        };
        include: {
            user: {
                select: {
                    id: true;
                    name: true;
                    username: true;
                    avatarUrl: true;
                    isPrivate: true;
                    isDeactivated: true;
                    whoCanMessage: true;
                };
            };
        };
        orderBy: ({
            joinedAt: "asc";
            userId?: undefined;
        } | {
            userId: "asc";
            joinedAt?: undefined;
        })[];
    };
};
export type ConversationAccess = Prisma.ConversationGetPayload<{
    include: typeof conversationAccessInclude;
}>;
export declare function getConversationAccessTx(tx: Prisma.TransactionClient, conversationId: string, userId: string): Promise<ConversationAccess | null>;
export declare function canSendToConversationTx(tx: Prisma.TransactionClient, conversation: ConversationAccess, senderId: string): Promise<boolean>;
export interface MessagePayload {
    conversationId: string;
    clientTempId: string;
    type: string;
    body?: string;
    mediaUrl?: string;
    mediaName?: string;
    mediaSize?: number;
    mediaDuration?: number;
    replyToId?: string;
    sharedPostId?: string;
}
export declare function validateMessagePayloadTx(tx: Prisma.TransactionClient, conversationId: string, viewerId: string, payload: MessagePayload): Promise<string | null>;
export interface MessageViewer {
    userId: string;
    clearedAt: Date | null;
}
export declare function serializeMessage(message: ChatMessage, viewer?: MessageViewer): MessageDTO;
export declare function toMessageDTO(message: {
    id: string;
}, viewer?: MessageViewer): Promise<MessageDTO>;
export declare function emitConversationEvent(io: Server, conversationId: string, event: string, payload: unknown): Promise<void>;
export declare function emitMessageToConversation(io: Server, conversationId: string, event: string, messageId: string, excludeSocketId?: string): Promise<MessageDTO | null>;
export declare function getReactions(messageId: string): Promise<{
    emoji: string;
    count: number;
    userIds: string[];
}[]>;
export declare function emitChatListUpdates(io: Server, conversationId: string): Promise<void>;
export declare function createMessageNotificationsTx(tx: Prisma.TransactionClient, message: {
    id: string;
    conversationId: string;
    senderId: string;
    type: string;
    body: string | null;
    mediaName: string | null;
}, recipients: {
    userId: string;
    isMuted: boolean;
}[], suppressedUserIds: Set<string>): Promise<string[]>;
export {};
