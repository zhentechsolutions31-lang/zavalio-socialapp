"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Label } from "@/src/components/ui/label";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Switch } from "@/src/components/ui/switch";
import { apiGet, apiPatch, apiPost } from "@/src/lib/api";

interface MeUser {
  id: string;
  name: string;
  username: string;
  email: string;
  isPrivate: boolean;
  showLastSeen: boolean;
  whoCanMessage: "EVERYONE" | "FOLLOWERS";
  muteAllNotifications: boolean;
}

type MeResponse = { user: MeUser };

const ME_KEY = ["me"] as const;

function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => apiGet<MeResponse>("/api/users/me"),
  });
}

function Section({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description?: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="text-muted-foreground hover:text-foreground mb-4 flex items-center gap-1 text-sm"
      >
        ← Back to Settings
      </button>
      <h2 className="mb-1 text-lg font-semibold">{title}</h2>
      {description && (
        <p className="text-muted-foreground mb-5 text-sm">{description}</p>
      )}
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function SectionSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="border-border flex items-center justify-between gap-4 rounded-xl border p-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-muted-foreground text-xs">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

// ───────────────────────────────────────────── Account

export function AccountSettings({ onBack }: { onBack: () => void }) {
  const query = useMe();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  async function deactivate() {
    setDeactivating(true);
    try {
      await apiPost<{ ok: boolean }>("/api/users/me/deactivate");
      await signOut({ callbackUrl: "/login" });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't deactivate account",
      );
      setDeactivating(false);
    }
  }

  return (
    <Section
      title="Account"
      description="Your account details and status."
      onBack={onBack}
    >
      {query.isLoading ? (
        <SectionSkeleton />
      ) : query.isError ? (
        <p className="text-destructive text-sm">
          Couldn&apos;t load your account. Please refresh.
        </p>
      ) : (
        <>
          <div className="border-border rounded-xl border p-4">
            <p className="text-muted-foreground text-xs">Email</p>
            <p className="mt-0.5 text-sm font-medium break-all">
              {query.data!.user.email}
            </p>
          </div>

          <div className="border-destructive/30 rounded-xl border p-4">
            <p className="text-sm font-medium">Deactivate account</p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Hides your profile and posts and blocks sign-in. You can&apos;t
              undo this yourself.
            </p>
            {confirming ? (
              <div className="mt-3 flex items-center gap-2">
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={deactivating}
                  onClick={() => void deactivate()}
                >
                  {deactivating ? "Deactivating…" : "Yes, deactivate"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={deactivating}
                  onClick={() => setConfirming(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="destructive"
                size="sm"
                className="mt-3"
                onClick={() => setConfirming(true)}
              >
                Deactivate
              </Button>
            )}
          </div>
        </>
      )}
    </Section>
  );
}

// ───────────────────────────────────────────── Privacy

export function PrivacySettings({ onBack }: { onBack: () => void }) {
  const query = useMe();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  const user = query.data?.user;

  async function patch(payload: Partial<MeUser>) {
    if (!user) return;
    const previous = user;
    // Optimistic update
    queryClient.setQueryData<MeResponse>(ME_KEY, {
      user: { ...user, ...payload },
    });
    setSaving(true);
    try {
      const res = await apiPatch<MeResponse>("/api/users/me", payload);
      queryClient.setQueryData(ME_KEY, res);
      toast.success("Privacy settings updated");
    } catch (error) {
      queryClient.setQueryData(ME_KEY, { user: previous });
      toast.error(
        error instanceof Error ? error.message : "Couldn't save changes",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section
      title="Privacy"
      description="Control who can see and reach you."
      onBack={onBack}
    >
      {query.isLoading ? (
        <SectionSkeleton />
      ) : !user ? (
        <p className="text-destructive text-sm">
          Couldn&apos;t load your settings. Please refresh.
        </p>
      ) : (
        <>
          <ToggleRow
            label="Private account"
            description="Only approved followers can see your posts."
            checked={user.isPrivate}
            disabled={saving}
            onChange={(v) => void patch({ isPrivate: v })}
          />
          <ToggleRow
            label="Show last seen"
            description="Let others see when you were last active."
            checked={user.showLastSeen}
            disabled={saving}
            onChange={(v) => void patch({ showLastSeen: v })}
          />
          <div className="border-border rounded-xl border p-4">
            <Label className="text-sm font-medium">Who can message me</Label>
            <select
              value={user.whoCanMessage}
              disabled={saving}
              onChange={(e) =>
                void patch({
                  whoCanMessage: e.target.value as MeUser["whoCanMessage"],
                })
              }
              className="border-input bg-background mt-2 w-full rounded-md border px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="EVERYONE">Everyone</option>
              <option value="FOLLOWERS">Followers only</option>
            </select>
          </div>
        </>
      )}
    </Section>
  );
}

// ───────────────────────────────────────────── Notifications

export function NotificationSettings({ onBack }: { onBack: () => void }) {
  const query = useMe();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  const user = query.data?.user;

  async function toggle(value: boolean) {
    if (!user) return;
    const previous = user;
    queryClient.setQueryData<MeResponse>(ME_KEY, {
      user: { ...user, muteAllNotifications: value },
    });
    setSaving(true);
    try {
      const res = await apiPatch<MeResponse>("/api/users/me", {
        muteAllNotifications: value,
      });
      queryClient.setQueryData(ME_KEY, res);
      toast.success(
        value
          ? "Message notifications muted"
          : "Message notifications unmuted",
      );
    } catch (error) {
      queryClient.setQueryData(ME_KEY, { user: previous });
      toast.error(
        error instanceof Error ? error.message : "Couldn't save changes",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section
      title="Notifications"
      description="Choose what alerts you receive."
      onBack={onBack}
    >
      {query.isLoading ? (
        <SectionSkeleton />
      ) : !user ? (
        <p className="text-destructive text-sm">
          Couldn&apos;t load your settings. Please refresh.
        </p>
      ) : (
        <ToggleRow
          label="Mute message notifications"
          description="Stop new-message alerts. Messages still arrive in your chats."
          checked={user.muteAllNotifications}
          disabled={saving}
          onChange={(v) => void toggle(v)}
        />
      )}
    </Section>
  );
}
