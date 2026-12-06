import type { Metadata } from "next";
import { ConnectionsClient } from "@/src/components/social/ConnectionsClient";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `Followers · @${username}` };
}

export default async function FollowersPage({ params }: Props) {
  const { username } = await params;
  return <ConnectionsClient username={username} kind="followers" />;
}
