import type { Metadata } from "next";
import { FeedClient } from "@/src/components/feed/FeedClient";

export const metadata: Metadata = { title: "Home" };

export default function FeedPage() {
  return <FeedClient />;
}
