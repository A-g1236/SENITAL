// Thin fetch helper for the Sentinel backend at /api/sentinel/v1/*.
// Mirrors the contract of secureFetch in lib/api.ts but uses the Sentinel
// path prefix so requests get proxied to the Python service on :8001.

export async function sentinelFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith("http") ? path : `/api/sentinel/v1${path}`;
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.text();
      const parsed = JSON.parse(body);
      detail = parsed.detail || parsed.error || detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }
  const text = await res.text();
  if (!text) return undefined as unknown as T;
  return JSON.parse(text) as T;
}
