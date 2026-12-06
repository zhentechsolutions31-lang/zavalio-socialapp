"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema } from "@/src/lib/validations";
import { z } from "zod";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import {
  User,
  Lock,
  LogOut,
  ChevronRight,
  Eye,
  EyeOff,
  Ban,
  UserCog,
  Shield,
  Bell,
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import {
  AccountSettings,
  PrivacySettings,
  NotificationSettings,
} from "@/src/components/settings/SettingsSections";

type PasswordForm = z.infer<typeof changePasswordSchema>;

type Section =
  | "main"
  | "password"
  | "account"
  | "privacy"
  | "notifications";

export function SettingsClient() {
  const [section, setSection] = useState<Section>("main");

  return (
    <div>
      {section === "main" && <MainMenu onSelect={setSection} />}
      {section === "password" && (
        <ChangePasswordSection onBack={() => setSection("main")} />
      )}
      {section === "account" && (
        <AccountSettings onBack={() => setSection("main")} />
      )}
      {section === "privacy" && (
        <PrivacySettings onBack={() => setSection("main")} />
      )}
      {section === "notifications" && (
        <NotificationSettings onBack={() => setSection("main")} />
      )}
    </div>
  );
}

function MainMenu({ onSelect }: { onSelect: (s: Section) => void }) {
  const links = [
    {
      icon: User,
      label: "Edit Profile",
      sub: "Name, bio, avatar, privacy",
      href: "/settings/profile",
    },
    {
      icon: Ban,
      label: "Blocked users",
      sub: "Review and unblock accounts",
      href: "/settings/blocked",
    },
  ];

  const sections: { icon: typeof User; label: string; sub: string; key: Section }[] =
    [
      {
        icon: UserCog,
        label: "Account",
        sub: "Email and account status",
        key: "account",
      },
      {
        icon: Shield,
        label: "Privacy",
        sub: "Private account, last seen, messages",
        key: "privacy",
      },
      {
        icon: Bell,
        label: "Notifications",
        sub: "Message notification preferences",
        key: "notifications",
      },
    ];

  return (
    <div className="space-y-2">
      {/* Nav links */}
      {links.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="border-border hover:bg-accent flex items-center gap-3 rounded-xl border p-4 transition-colors"
        >
          <item.icon size={18} className="text-muted-foreground shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{item.label}</p>
            <p className="text-muted-foreground text-xs">{item.sub}</p>
          </div>
          <ChevronRight size={16} className="text-muted-foreground" />
        </Link>
      ))}

      {/* Inline settings sections */}
      {sections.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onSelect(item.key)}
          className="border-border hover:bg-accent flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors"
        >
          <item.icon size={18} className="text-muted-foreground shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{item.label}</p>
            <p className="text-muted-foreground text-xs">{item.sub}</p>
          </div>
          <ChevronRight size={16} className="text-muted-foreground" />
        </button>
      ))}

      {/* Change password */}
      <button
        onClick={() => onSelect("password")}
        className="border-border hover:bg-accent flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors"
      >
        <Lock size={18} className="text-muted-foreground shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Change Password</p>
          <p className="text-muted-foreground text-xs">
            Update your login password
          </p>
        </div>
        <ChevronRight size={16} className="text-muted-foreground" />
      </button>

      {/* Logout */}
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        className="border-destructive/30 hover:bg-destructive/5 text-destructive flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors"
      >
        <LogOut size={18} className="shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium">Log out</p>
          <p className="text-destructive/70 text-xs">
            Sign out of your account
          </p>
        </div>
      </button>
    </div>
  );
}

function ChangePasswordSection({ onBack }: { onBack: () => void }) {
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordForm>({
    resolver: zodResolver(changePasswordSchema),
  });

  async function onSubmit(values: PasswordForm) {
    setServerError(null);
    setSuccess(false);

    const res = await fetch("/api/users/me/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = await res.json();
    if (!res.ok) {
      setServerError(data.error ?? "Something went wrong");
      return;
    }

    setSuccess(true);
    reset();
  }

  return (
    <div>
      <button
        onClick={onBack}
        className="text-muted-foreground hover:text-foreground mb-4 flex items-center gap-1 text-sm"
      >
        ← Back to Settings
      </button>

      <h2 className="mb-5 text-lg font-semibold">Change Password</h2>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Current password */}
        <div>
          <Label htmlFor="currentPassword">Current password</Label>
          <div className="relative mt-1">
            <Input
              id="currentPassword"
              type={showCurrent ? "text" : "password"}
              className="pr-10"
              {...register("currentPassword")}
            />
            <button
              type="button"
              className="text-muted-foreground absolute top-1/2 right-3 -translate-y-1/2"
              onClick={() => setShowCurrent((v) => !v)}
              tabIndex={-1}
            >
              {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.currentPassword && (
            <p className="text-destructive mt-1 text-xs">
              {errors.currentPassword.message}
            </p>
          )}
        </div>

        {/* New password */}
        <div>
          <Label htmlFor="newPassword">New password</Label>
          <div className="relative mt-1">
            <Input
              id="newPassword"
              type={showNew ? "text" : "password"}
              className="pr-10"
              {...register("newPassword")}
            />
            <button
              type="button"
              className="text-muted-foreground absolute top-1/2 right-3 -translate-y-1/2"
              onClick={() => setShowNew((v) => !v)}
              tabIndex={-1}
            >
              {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.newPassword && (
            <p className="text-destructive mt-1 text-xs">
              {errors.newPassword.message}
            </p>
          )}
        </div>

        {serverError && (
          <p className="text-destructive text-sm">{serverError}</p>
        )}
        {success && (
          <p className={cn("text-sm text-green-600 dark:text-green-400")}>
            Password updated successfully!
          </p>
        )}

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? "Updating…" : "Update password"}
        </Button>
      </form>
    </div>
  );
}
