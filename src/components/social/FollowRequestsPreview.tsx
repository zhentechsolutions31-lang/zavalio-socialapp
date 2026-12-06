"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, UserPlus } from "lucide-react";
import { FollowRequestItem } from "@/src/components/social/FollowRequestItem";
import { apiGet } from "@/src/lib/api";
import type { FollowRequestDTO } from "@/src/types";

export function FollowRequestsPreview() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = ["follow-requests", "preview"] as const;
  const query = useQuery({
    queryKey,
    queryFn: () =>
      apiGet<{ requests: FollowRequestDTO[] }>(
        "/api/users/me/follow-requests?limit=3",
      ),
  });

  if (query.isLoading || query.isError || !query.data?.requests.length)
    return null;

  function handleResponded() {
    void queryClient.invalidateQueries({ queryKey: ["follow-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    router.refresh();
  }

  return (
    <section className="border-border bg-card mb-4 rounded-2xl border">
      <div className="flex items-center justify-between px-4 pt-4">
        <div className="flex items-center gap-2">
          <UserPlus className="text-primary size-4" />
          <h2 className="text-sm font-semibold">Follow requests</h2>
        </div>
        <Link
          href="/follow-requests"
          className="text-primary flex items-center gap-1 text-xs font-medium hover:underline"
        >
          See all <ArrowRight className="size-3" />
        </Link>
      </div>
      <div className="divide-border divide-y">
        {query.data.requests.map((request) => (
          <FollowRequestItem
            key={request.requestId}
            request={request}
            onResponded={handleResponded}
          />
        ))}
      </div>
    </section>
  );
}
