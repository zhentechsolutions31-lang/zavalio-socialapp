import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDistanceToNow, format, isToday, isYesterday } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Human-readable relative time: "5m ago", "2h ago" */
export function timeAgo(date: Date | string): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

/** Chat date separator label: "Today", "Yesterday", or formatted date */
export function chatDateLabel(date: Date | string): string {
  const d = new Date(date);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "d MMM yyyy");
}

/** Short time (HH:mm) for message timestamps */
export function shortTime(date: Date | string): string {
  return format(new Date(date), "HH:mm");
}

/** Format call duration from seconds: "03:24" */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/** Clamp a number between min and max */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Validate cursor-pagination limit from query params */
export function parsePaginationParams(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined>,
): { cursor: string | undefined; limit: number } {
  const raw =
    searchParams instanceof URLSearchParams
      ? { cursor: searchParams.get("cursor"), limit: searchParams.get("limit") }
      : {
          cursor: Array.isArray(searchParams.cursor)
            ? searchParams.cursor[0]
            : searchParams.cursor,
          limit: Array.isArray(searchParams.limit)
            ? searchParams.limit[0]
            : searchParams.limit,
        };

  const limit = Math.min(
    Math.max(1, parseInt(raw.limit ?? "20", 10) || 20),
    50,
  );
  return { cursor: raw.cursor ?? undefined, limit };
}

/** Strip undefined keys from an object (useful for Prisma where clauses) */
export function compact<T extends Record<string, unknown>>(
  obj: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}
