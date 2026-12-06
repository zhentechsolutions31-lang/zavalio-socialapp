import type { Metadata } from "next";
import { NotificationsClient } from "@/src/components/notifications/NotificationsClient";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-[630px] px-4 py-6">
      <h1 className="mb-4 text-xl font-semibold">Notifications</h1>
      <NotificationsClient />
    </div>
  );
}
