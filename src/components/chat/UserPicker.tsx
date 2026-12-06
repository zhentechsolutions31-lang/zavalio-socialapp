"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/src/components/ui/input";
import { UserAvatar } from "@/src/components/ui/UserAvatar";
import { apiGet } from "@/src/lib/api";
import type { UserDTO } from "@/src/types";

interface UserPickerProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  excludeIds?: string[];
  maxSelected?: number;
  placeholder?: string;
  autoFocus?: boolean;
}

export function UserPicker({
  selectedIds,
  onChange,
  excludeIds = [],
  maxSelected = 49,
  placeholder = "Search people",
  autoFocus,
}: UserPickerProps) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      apiGet<{ users: UserDTO[] }>(
        `/api/users/search?q=${encodeURIComponent(term)}&limit=20`,
      )
        .then((data) => {
          if (!controller.signal.aborted) setUsers(data.users);
        })
        .catch(() => {
          if (!controller.signal.aborted) setUsers([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const excluded = new Set([...excludeIds, ...selectedIds]);
  const results =
    query.trim().length >= 2
      ? users.filter((user) => !excluded.has(user.id))
      : [];

  function select(user: UserDTO) {
    if (selectedIds.length >= maxSelected) return;
    onChange([...selectedIds, user.id]);
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLoading(false);
          }}
          placeholder={placeholder}
          className="pl-9"
          autoFocus={autoFocus}
          aria-label={placeholder}
        />
      </div>

      {selectedIds.length > 0 && (
        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
          {selectedIds.map((id) => {
            const user = users.find((item) => item.id === id);
            return (
              <span
                key={id}
                className="bg-muted inline-flex items-center gap-1 rounded-full py-1 pr-2 pl-1 text-xs"
              >
                {user ? (
                  <UserAvatar
                    name={user.name}
                    username={user.username}
                    avatarUrl={user.avatarUrl}
                    size="xs"
                  />
                ) : null}
                <span>{user?.name ?? "Selected"}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange(selectedIds.filter((item) => item !== id))
                  }
                  aria-label={`Remove ${user?.name ?? "person"}`}
                  className="hover:bg-accent rounded-full p-0.5"
                >
                  <X className="size-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="max-h-64 space-y-1 overflow-y-auto">
        {loading ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
            <Loader2 className="size-4 animate-spin" /> Searching
          </div>
        ) : results.length > 0 ? (
          results.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => select(user)}
              disabled={selectedIds.length >= maxSelected}
              className="hover:bg-accent flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left disabled:opacity-50"
            >
              <UserAvatar
                name={user.name}
                username={user.username}
                avatarUrl={user.avatarUrl}
                size="sm"
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {user.name}
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  @{user.username}
                </span>
              </span>
            </button>
          ))
        ) : query.trim().length >= 2 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            No people found.
          </p>
        ) : (
          <p className="text-muted-foreground py-6 text-center text-sm">
            Type at least two characters to search.
          </p>
        )}
      </div>
    </div>
  );
}
