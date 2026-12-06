// Tiny typed fetch helpers for client components.

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ?? "Request failed";
  } catch {
    return "Request failed";
  }
}

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as T;
}

export async function apiSend<T>(
  url: string,
  method: "POST" | "PATCH" | "DELETE" | "PUT",
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as T;
}

export const apiPost = <T>(url: string, body?: unknown) =>
  apiSend<T>(url, "POST", body);
export const apiPatch = <T>(url: string, body?: unknown) =>
  apiSend<T>(url, "PATCH", body);
export const apiDelete = <T>(url: string, body?: unknown) =>
  apiSend<T>(url, "DELETE", body);
