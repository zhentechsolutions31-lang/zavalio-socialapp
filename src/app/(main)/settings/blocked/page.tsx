import type { Metadata } from "next";
import { BlockedUsersClient } from "@/src/components/settings/BlockedUsersClient";

export const metadata: Metadata = { title: "Blocked users" };

export default function BlockedUsersPage() {
  return <BlockedUsersClient />;
}
