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

const DEMO_EMAIL = process.env.NEXT_PUBLIC_SENTINEL_DEMO_EMAIL ?? "admin@sentinel.local";
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_SENTINEL_DEMO_PASSWORD ?? "sentinel123";

let bootstrapPromise: Promise<void> | null = null;

async function bootstrapSession(): Promise<void> {
  if (typeof window === "undefined") return;
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = fetch("/api/sentinel/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
  }).then(() => {
    /* swallow — if it fails the next request just surfaces 401 */
  }).catch(() => {});
  return bootstrapPromise;
}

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
  let res = await rawFetch<T>(path, init);
  if (res.status === 401) {
    bootstrapPromise = null; // force a fresh attempt
    await bootstrapSession();
    res = await rawFetch<T>(path, init);
  }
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
