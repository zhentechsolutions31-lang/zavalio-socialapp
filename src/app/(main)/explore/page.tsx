import type { Metadata } from "next";
import { ExploreClient } from "@/src/components/feed/ExploreClient";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return <ExploreClient />;
}
