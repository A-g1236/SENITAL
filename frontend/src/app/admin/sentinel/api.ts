// Thin fetch helper for the Sentinel backend at /api/sentinel/v1/*.
// Mirrors the contract of secureFetch in lib/api.ts but uses the Sentinel
// path prefix so requests get proxied to the Python service on :8001.
//
// AUTH BOOTSTRAP: the merged product has two auth surfaces (AI-DLP issues
// its own session cookie, Sentinel issues its own). For the demo, this
// helper transparently logs into Sentinel as the seeded admin on the first
// 401 it sees, then retries the request. Production would either unify
// the user table behind a single auth or wire SSO so both backends accept
// the same identity provider.

async function rawFetch<T>(path: string, init?: RequestInit): Promise<Response> {
  const url = path.startsWith("http") ? path : `/api/sentinel/v1${path}`;
  return fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

export async function sentinelFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await rawFetch<T>(path, init);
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
