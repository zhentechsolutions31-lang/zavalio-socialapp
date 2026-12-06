import type { Metadata } from "next";
import { ChatWindow } from "@/src/components/chat/ChatWindow";

export const metadata: Metadata = { title: "Chat" };

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return <ChatWindow key={conversationId} conversationId={conversationId} />;
}
