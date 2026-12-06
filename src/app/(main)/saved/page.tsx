import type { Metadata } from "next";
import { SavedClient } from "@/src/components/feed/SavedClient";

export const metadata: Metadata = { title: "Saved" };

export default function SavedPage() {
  return <SavedClient />;
}
