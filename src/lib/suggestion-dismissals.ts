const STORAGE_KEY = "wallspot:dismissed-suggestions";
const CHANGE_EVENT = "wallspot:dismissed-suggestions-change";
const EMPTY: string[] = [];
let snapshot: string[] | null = null;

function read(): string[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const parsed: unknown = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string");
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

export function subscribeToSuggestionDismissals(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function dismissSuggestion(userId: string) {
  const current = getSnapshot();
  if (current.includes(userId)) return;
  snapshot = [...current, userId];
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Keep the in-memory dismissal when storage is unavailable.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

export {
  getSnapshot as getSuggestionDismissalsSnapshot,
  getServerSnapshot as getSuggestionDismissalsServerSnapshot,
};
