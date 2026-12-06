import { auth } from "@/src/lib/auth";
import { redirect } from "next/navigation";
import { Sidebar } from "@/src/components/layout/Sidebar";
import { BottomNav } from "@/src/components/layout/BottomNav";
import { TopBar } from "@/src/components/layout/TopBar";
import { ComposerModal } from "@/src/components/posts/ComposerModal";
import { SharePostDialog } from "@/src/components/chat/SharePostDialog";
import { CallProvider } from "@/src/components/calls/CallProvider";
import { StoriesLazy } from "@/src/components/stories/StoriesLazy";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <CallProvider>
      <div className="flex min-h-screen w-full">
        {/* Desktop left sidebar */}
        <Sidebar />

        {/* Main content area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile top bar */}
          <TopBar />

          {/* Page content — padded bottom on mobile for bottom nav */}
          <main className="flex-1 pb-14 lg:pb-0">{children}</main>
        </div>

        {/* Mobile bottom navigation */}
        <BottomNav />
        <ComposerModal />
        <SharePostDialog />
        <StoriesLazy />
      </div>
    </CallProvider>
  );
}
