"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateProfileSchema } from "@/src/lib/validations";
import { z } from "zod";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { Switch } from "@/src/components/ui/switch";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { uploadToCloudinary } from "@/src/lib/upload";

type FormValues = z.infer<typeof updateProfileSchema>;

interface User {
  id: string;
  name: string;
  username: string;
  bio?: string | null;
  website?: string | null;
  location?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  isPrivate: boolean;
  showLastSeen: boolean;
  whoCanMessage: string;
}

export function EditProfileForm({ user }: { user: User }) {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const [serverError, setServerError] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);

  async function handleImageUpload(
    file: File | undefined,
    field: "avatarUrl" | "coverUrl",
  ) {
    if (!file) return;
    const setUploading =
      field === "avatarUrl" ? setAvatarUploading : setCoverUploading;
    setUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file, "avatars");
      setValue(field, uploaded.url, { shouldDirty: true });
      toast.success("Image uploaded");
    } catch {
      toast.error("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    control,
    setValue,
  } = useForm<FormValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      name: user.name,
      username: user.username,
      bio: user.bio ?? "",
      website: user.website ?? "",
      location: user.location ?? "",
      avatarUrl: user.avatarUrl ?? "",
      coverUrl: user.coverUrl ?? "",
      dateOfBirth: user.dateOfBirth ?? "",
      gender: (user.gender as FormValues["gender"]) ?? "PREFER_NOT_TO_SAY",
      isPrivate: user.isPrivate,
      showLastSeen: user.showLastSeen,
      whoCanMessage:
        (user.whoCanMessage as "EVERYONE" | "FOLLOWERS") ?? "EVERYONE",
    },
  });

  const isPrivate = useWatch({ control, name: "isPrivate" });
  const showLastSeen = useWatch({ control, name: "showLastSeen" });
  const watchedName = useWatch({ control, name: "name" }) ?? user.name;
  const watchedUsername =
    useWatch({ control, name: "username" }) ?? user.username;
  const watchedAvatar = useWatch({ control, name: "avatarUrl" });
  const watchedCover = useWatch({ control, name: "coverUrl" });

  async function onSubmit(values: FormValues) {
    setServerError(null);

    // Strip empty strings → undefined so they don't overwrite with ""
    const payload = Object.fromEntries(
      Object.entries(values).filter(([, v]) => v !== ""),
    );

    const res = await fetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      setServerError(data.error ?? "Something went wrong");
      return;
    }

    // Refresh session so avatar/username update in sidebar
    await updateSession({
      name: data.user.name,
      username: data.user.username,
      avatarUrl: data.user.avatarUrl,
    });

    toast.success("Profile saved");
    setTimeout(() => {
      router.push(`/profile/${data.user.username}`);
    }, 800);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Avatar preview + upload */}
      <div className="flex items-center gap-4">
        <UserAvatar
          name={watchedName}
          username={watchedUsername}
          avatarUrl={watchedAvatar || null}
          size="lg"
        />
        <div className="flex-1">
          <Label htmlFor="avatarUrl">Avatar URL</Label>
          <Input
            id="avatarUrl"
            placeholder="https://..."
            {...register("avatarUrl")}
            className="mt-1"
          />
          {errors.avatarUrl && (
            <p className="text-destructive mt-1 text-xs">
              {errors.avatarUrl.message}
            </p>
          )}
          <p className="text-muted-foreground mt-1 text-xs">
            Upload an image, or paste a Cloudinary URL.
          </p>
          <label className="mt-2 inline-block">
            <span className="bg-secondary text-secondary-foreground hover:bg-secondary/80 inline-flex h-8 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium">
              {avatarUploading ? "Uploading…" : "Upload avatar"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={avatarUploading}
              onChange={(e) => {
                void handleImageUpload(e.target.files?.[0], "avatarUrl");
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      {/* Cover photo */}
      <div>
        <Label htmlFor="coverUrl">Cover photo URL</Label>
        {watchedCover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={watchedCover}
            alt="Cover preview"
            className="mt-1 h-32 w-full rounded-lg object-cover"
          />
        ) : null}
        <Input
          id="coverUrl"
          placeholder="https://..."
          {...register("coverUrl")}
          className="mt-1"
        />
        {errors.coverUrl && (
          <p className="text-destructive mt-1 text-xs">
            {errors.coverUrl.message}
          </p>
        )}
        <p className="text-muted-foreground mt-1 text-xs">
          Upload an image, or paste a Cloudinary URL.
        </p>
        <label className="mt-2 inline-block">
          <span className="bg-secondary text-secondary-foreground hover:bg-secondary/80 inline-flex h-8 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium">
            {coverUploading ? "Uploading…" : "Upload cover photo"}
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={coverUploading}
            onChange={(e) => {
              void handleImageUpload(e.target.files?.[0], "coverUrl");
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {/* Name */}
      <div>
        <Label htmlFor="name">Display name</Label>
        <Input id="name" {...register("name")} className="mt-1" />
        {errors.name && (
          <p className="text-destructive mt-1 text-xs">{errors.name.message}</p>
        )}
      </div>

      {/* Username */}
      <div>
        <Label htmlFor="username">Username</Label>
        <div className="relative mt-1">
          <span className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2 text-sm">
            @
          </span>
          <Input id="username" className="pl-7" {...register("username")} />
        </div>
        {errors.username && (
          <p className="text-destructive mt-1 text-xs">
            {errors.username.message}
          </p>
        )}
      </div>

      {/* Bio */}
      <div>
        <Label htmlFor="bio">Bio</Label>
        <Textarea
          id="bio"
          rows={3}
          maxLength={150}
          className="mt-1 resize-none"
          {...register("bio")}
        />
        {errors.bio && (
          <p className="text-destructive mt-1 text-xs">{errors.bio.message}</p>
        )}
      </div>

      {/* Website */}
      <div>
        <Label htmlFor="website">Website</Label>
        <Input
          id="website"
          placeholder="https://yoursite.com"
          {...register("website")}
          className="mt-1"
        />
        {errors.website && (
          <p className="text-destructive mt-1 text-xs">
            {errors.website.message}
          </p>
        )}
      </div>

      {/* Location */}
      <div>
        <Label htmlFor="location">Location</Label>
        <Input
          id="location"
          placeholder="City, Country"
          {...register("location")}
          className="mt-1"
        />
      </div>

      {/* Date of birth */}
      <div>
        <Label htmlFor="dateOfBirth">Date of birth</Label>
        <Input
          id="dateOfBirth"
          type="date"
          {...register("dateOfBirth")}
          className="mt-1"
        />
        {errors.dateOfBirth && (
          <p className="text-destructive mt-1 text-xs">
            {errors.dateOfBirth.message}
          </p>
        )}
      </div>

      {/* Gender */}
      <div>
        <Label htmlFor="gender">Gender</Label>
        <select
          id="gender"
          {...register("gender")}
          className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
        >
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
          <option value="OTHER">Other</option>
          <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
        </select>
        {errors.gender && (
          <p className="text-destructive mt-1 text-xs">
            {errors.gender.message}
          </p>
        )}
      </div>

      {/* Privacy toggles */}
      <div className="border-border space-y-4 rounded-lg border p-4">
        <h3 className="text-sm font-medium">Privacy</h3>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Private account</p>
            <p className="text-muted-foreground text-xs">
              Only approved followers can see your posts. Existing followers
              stay when you switch to a private account.
            </p>
          </div>
          <Switch
            checked={isPrivate ?? false}
            onCheckedChange={(v) => setValue("isPrivate", v)}
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show last seen</p>
            <p className="text-muted-foreground text-xs">
              Let others see when you were last active
            </p>
          </div>
          <Switch
            checked={showLastSeen ?? true}
            onCheckedChange={(v) => setValue("showLastSeen", v)}
          />
        </div>

        <div>
          <Label className="text-sm font-medium">Who can message me</Label>
          <select
            {...register("whoCanMessage")}
            className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
          >
            <option value="EVERYONE">Everyone</option>
            <option value="FOLLOWERS">Followers only</option>
          </select>
        </div>
      </div>

      {serverError && <p className="text-destructive text-sm">{serverError}</p>}

      <div className="flex gap-3">
        <Button type="submit" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
