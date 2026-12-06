const STORAGE_KEY = "wallspot:recent-searches";
const CHANGE_EVENT = "wallspot:recent-searches-change";
const EMPTY: string[] = [];
const MAX_RECENT = 8;
let snapshot: string[] | null = null;

function read(): string[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function getSnapshot(): string[] {
  if (snapshot === null) snapshot = read();
  return snapshot;
}

function getServerSnapshot(): string[] {
  return EMPTY;
}

function write(values: string[]) {
  snapshot = values.slice(0, MAX_RECENT);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage can be disabled; the in-memory list still works for this page.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

export function subscribeToRecentSearches(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handleChange = () => {
    snapshot = null;
    callback();
  };
  window.addEventListener(CHANGE_EVENT, handleChange);
  window.addEventListener("storage", handleChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handleChange);
    window.removeEventListener("storage", handleChange);
  };
}

export function addRecentSearch(raw: string) {
  const query = raw.trim();
  if (!query) return;
  const current = getSnapshot();
  const next = [
    query,
    ...current.filter((item) => item.toLowerCase() !== query.toLowerCase()),
  ].slice(0, MAX_RECENT);
  write(next);
}

export function removeRecentSearch(query: string) {
  write(getSnapshot().filter((item) => item !== query));
}

export function clearRecentSearches() {
  write([]);
}

export {
  getSnapshot as getRecentSearchesSnapshot,
  getServerSnapshot as getRecentSearchesServerSnapshot,
};
