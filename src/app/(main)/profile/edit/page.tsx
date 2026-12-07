import type { Metadata } from "next";
import { auth } from "@/src/lib/auth";
import { redirect } from "next/navigation";
import { EditProfileForm } from "@/src/components/profile/EditProfileForm";
import { prisma } from "@/src/lib/prisma";

export const metadata: Metadata = { title: "Edit Profile" };

export default async function EditProfilePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      bio: true,
      website: true,
      location: true,
      avatarUrl: true,
      coverUrl: true,
      dateOfBirth: true,
      gender: true,
      isPrivate: true,
      showLastSeen: true,
      whoCanMessage: true,
    },
  });

  if (!user) redirect("/login");

  return (
    <div className="max-w-[630px] mx-auto px-4 py-6">
      <h1 className="text-xl font-semibold mb-6">Edit Profile</h1>
      <EditProfileForm
        user={{
          ...user,
          dateOfBirth: user.dateOfBirth
            ? user.dateOfBirth.toISOString().slice(0, 10)
            : null,
        }}
      />
    </div>
  );
}
