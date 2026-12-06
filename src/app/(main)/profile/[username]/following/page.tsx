import type { Metadata } from "next";
import { ConnectionsClient } from "@/src/components/social/ConnectionsClient";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `Following · @${username}` };
}

export default async function FollowingPage({ params }: Props) {
  const { username } = await params;
  return <ConnectionsClient username={username} kind="following" />;
}
