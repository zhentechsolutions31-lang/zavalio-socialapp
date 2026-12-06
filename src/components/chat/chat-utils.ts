import type {
  ConversationDTO,
  ConversationParticipantDTO,
  MessageDTO,
} from "@/src/types";
import { callLogLabel, parseCallLog } from "@/src/lib/call-utils";

export function activeParticipants(conversation: ConversationDTO) {
  return conversation.participants.filter((participant) => !participant.leftAt);
}

export function otherParticipant(
  conversation: ConversationDTO,
  viewerId: string,
): ConversationParticipantDTO | undefined {
  return (
    activeParticipants(conversation).find(
      (participant) => participant.userId !== viewerId,
    ) ??
    conversation.participants.find(
      (participant) => participant.userId !== viewerId,
    )
  );
}

export function conversationTitle(
  conversation: ConversationDTO,
  viewerId: string,
): string {
  if (conversation.isGroup) {
    return conversation.name?.trim() || "Unnamed group";
  }
  return otherParticipant(conversation, viewerId)?.user.name ?? "Conversation";
}

export function conversationAvatar(
  conversation: ConversationDTO,
  viewerId: string,
) {
  if (conversation.isGroup) {
    return {
      name: conversationTitle(conversation, viewerId),
      username: undefined,
      avatarUrl: conversation.photoUrl,
    };
  }
  const user = otherParticipant(conversation, viewerId)?.user;
  return {
    name: user?.name ?? "Conversation",
    username: user?.username,
    avatarUrl: user?.avatarUrl,
  };
}

export function messagePreview(
  message: MessageDTO | null,
  viewerId: string,
): string {
  if (!message) return "No messages yet";
  if (message.deletedForEveryone) return "This message was deleted";
  const prefix = message.senderId === viewerId ? "You: " : "";
  switch (message.type) {
    case "IMAGE":
      return `${prefix}Photo`;
    case "VIDEO":
      return `${prefix}Video`;
    case "VOICE":
      return `${prefix}Voice note`;
    case "FILE":
      return `${prefix}${message.mediaName || "File"}`;
    case "POST_SHARE":
      return `${prefix}Shared a post`;
    case "CALL_LOG": {
      const data = parseCallLog(message.body);
      return data
        ? callLogLabel(data, message.senderId === viewerId).text
        : message.body || "Call";
    }
    case "SYSTEM":
      return message.body || "Group updated";
    default:
      return `${prefix}${message.body || "Message"}`;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function canEditMessage(message: MessageDTO): boolean {
  return (
    message.type === "TEXT" &&
    !message.deletedForEveryone &&
    Date.now() - new Date(message.createdAt).getTime() <= 15 * 60 * 1000
  );
}

export function canDeleteForEveryone(message: MessageDTO): boolean {
  return (
    !message.deletedForEveryone &&
    Date.now() - new Date(message.createdAt).getTime() <= 60 * 60 * 1000
  );
}
