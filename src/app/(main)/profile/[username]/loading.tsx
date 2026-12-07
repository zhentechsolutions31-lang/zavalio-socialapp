import { Skeleton } from "@/src/components/ui/skeleton";

/** Loading shell for a profile page: header (cover, avatar, name, stats) + tabs. */
export default function ProfileLoading() {
  return (
    <div className="mx-auto max-w-[630px] pb-10" aria-busy>
      {/* Cover photo */}
      <Skeleton className="h-32 w-full rounded-none sm:h-44" />

      <div className="px-4">
        {/* Avatar + action row */}
        <div className="-mt-10 mb-3 flex items-end justify-between">
          <Skeleton className="size-20 rounded-full ring-4 ring-background" />
          <Skeleton className="h-8 w-24" />
        </div>

        {/* Name + username */}
        <div className="mb-2 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-28" />
        </div>

        {/* Bio */}
        <div className="mb-3 space-y-2">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>

        {/* Stats */}
        <div className="mb-4 flex gap-5">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>

      {/* Tabs */}
      <div className="border-border flex border-b px-4">
        {["Posts", "Media", "Saved", "Liked"].map((label) => (
          <Skeleton key={label} className="mx-2 my-3 h-4 w-14" />
        ))}
      </div>

      {/* Post cards */}
      <div className="space-y-3 py-4" aria-label="Loading posts">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="border-border bg-card border-y p-4 sm:rounded-2xl sm:border"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-2.5 w-24" />
              </div>
            </div>
            <Skeleton className="mt-4 aspect-[4/5] rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
