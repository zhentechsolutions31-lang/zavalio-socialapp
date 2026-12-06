"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Home,
  Compass,
  Bell,
  PlusSquare,
  MessageCircle,
  User,
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useUIStore } from "@/src/store/useUIStore";
import { useChatStore } from "@/src/store/useChatStore";

export function BottomNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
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

  const items = [
    { href: "/feed", icon: Home, label: "Home" },
    { href: "/explore", icon: Compass, label: "Explore" },
    {
      href: null,
      icon: PlusSquare,
      label: "Create",
      action: () => setComposeOpen(true),
    },
    { href: "/notifications", icon: Bell, label: "Notifications" },
    { href: "/messages", icon: MessageCircle, label: "Messages" },
    { href: profileHref, icon: User, label: "Profile" },
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-around bg-background border-t border-border h-14 safe-area-inset-bottom"
      aria-label="Main navigation"
    >
      {items.map(({ href, icon: Icon, label, action }) => {
        const active =
          href !== null &&
          (pathname === href || pathname.startsWith(href + "/"));

        const className = cn(
          "flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[10px] font-medium transition-colors min-h-[44px]",
          active
            ? "text-primary"
            : "text-muted-foreground hover:text-foreground",
        );

        const badgeCount =
          label === "Messages"
            ? messageUnreadCount
            : label === "Notifications"
              ? notificationCount
              : 0;
        const icon = (
          <span className="relative">
            <Icon size={22} />
            {badgeCount > 0 && (
              <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold">
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
          </span>
        );

        if (action) {
          return (
            <button
              key={label}
              onClick={action}
              className={className}
              aria-label={label}
            >
              {icon}
              <span>{label}</span>
            </button>
          );
        }

        return (
          <Link
            key={href}
            href={href!}
            className={className}
            aria-current={active ? "page" : undefined}
            aria-label={label}
          >
            {icon}
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
