"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  Home,
  Compass,
  Bell,
  MessageCircle,
  Phone,
  Settings,
  Search,
  PlusSquare,
  LogOut,
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { ThemeToggle } from "@/src/components/layout/ThemeToggle";
import { useSocket } from "@/src/hooks/useSocket";
import { useUIStore } from "@/src/store/useUIStore";
import { useChatStore } from "@/src/store/useChatStore";
import { UserAvatar } from "@/src/components/ui/UserAvatar";

const navItems = [
  { href: "/feed", icon: Home, label: "Home" },
  { href: "/explore", icon: Compass, label: "Explore" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "/notifications", icon: Bell, label: "Notifications" },
  { href: "/messages", icon: MessageCircle, label: "Messages" },
  { href: "/calls", icon: Phone, label: "Calls" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { socketStatus } = useSocket();
  const { setComposeOpen, notificationCount } = useUIStore();
  const messageUnreadCount = useChatStore((state) =>
    state.conversations.reduce(
      (total, conversation) => total + conversation.unreadCount,
      0,
    ),
  );

  const profileHref = session?.user?.username
    ? `/profile/${session.user.username}`
    : "/profile";

  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 h-screen sticky top-0 border-r border-border bg-background overflow-y-auto px-3 py-6">
      {/* Logo */}
      <Link
        href="/feed"
        className="mb-8 px-3 text-2xl font-bold text-brand-gradient"
        aria-label="SocialApp home"
      >
        SocialApp
      </Link>

      {/* Nav */}
      <nav className="flex flex-col gap-1 flex-1">
        {navItems.map(({ href, icon: Icon, label }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          const badgeCount =
            label === "Messages"
              ? messageUnreadCount
              : label === "Notifications"
                ? notificationCount
                : 0;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors min-h-[44px]",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <span className="relative shrink-0">
                <Icon size={20} />
                {badgeCount > 0 && (
                  <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold">
                    {badgeCount > 99 ? "99+" : badgeCount}
                  </span>
                )}
              </span>
              {label}
            </Link>
          );
        })}

        {/* Create post */}
        <button
          onClick={() => setComposeOpen(true)}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors min-h-[44px] mt-1"
          aria-label="Create new post"
        >
          <PlusSquare size={20} />
          Create
        </button>

        {/* Profile */}
        <Link
          href={profileHref}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors min-h-[44px] mt-1",
            pathname.startsWith("/profile")
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
          aria-current={pathname.startsWith("/profile") ? "page" : undefined}
        >
          <UserAvatar
            name={session?.user?.name ?? "?"}
            username={session?.user?.username}
            avatarUrl={session?.user?.avatarUrl}
            size="xs"
          />
          Profile
        </Link>
      </nav>

      {/* Bottom: user info + theme + logout */}
      <div className="mt-4 space-y-2">
        {session?.user && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted/50">
            <UserAvatar
              name={session.user.name ?? "?"}
              username={session.user.username}
              avatarUrl={session.user.avatarUrl}
              size="sm"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{session.user.name}</p>
              <p className="text-xs text-muted-foreground truncate">
                @{session.user.username}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 px-1">
          <ThemeToggle />
          {process.env.NODE_ENV === "development" && (
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                socketStatus === "connected"
                  ? "bg-success"
                  : socketStatus === "connecting"
                    ? "bg-warning animate-pulse"
                    : "bg-destructive",
              )}
              title={`Socket: ${socketStatus}`}
              aria-label={`Socket: ${socketStatus}`}
            />
          )}
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors px-2 py-1 rounded-lg hover:bg-destructive/10"
            aria-label="Log out"
          >
            <LogOut size={14} />
            Log out
          </button>
        </div>
      </div>
    </aside>
  );
}
