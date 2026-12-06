import type { Metadata } from "next";
import { auth } from "@/src/lib/auth";
import { redirect } from "next/navigation";
import { SettingsClient } from "@/src/components/settings/SettingsClient";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  return (
    <div className="max-w-[630px] mx-auto px-4 py-6">
      <h1 className="text-xl font-semibold mb-6">Settings</h1>
      <SettingsClient />
    </div>
  );
}
