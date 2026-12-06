import type { Metadata } from "next";
import { FollowRequestsClient } from "@/src/components/social/FollowRequestsClient";

export const metadata: Metadata = { title: "Follow requests" };

export default function FollowRequestsPage() {
  return <FollowRequestsClient />;
}
