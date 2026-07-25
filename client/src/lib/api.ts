/**
 * Centralized API service layer for SENITAL Client.
 * Connects directly to the decoupled backend microservice via NEXT_PUBLIC_API_URL.
 */

export const getApiBaseUrl = (): string => {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
};

export async function secureFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const fullUrl = path.startsWith("http") ? path : `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;
  
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(fullUrl, {
    ...options,
    credentials: "include",
    headers,
  });

  if (!res.ok) {
    let errorMsg = `Request failed with status ${res.status}`;
    try {
      const text = await res.text();
      if (text) {
        const err = JSON.parse(text);
        errorMsg = err.detail || err.message || err.error || errorMsg;
      }
    } catch {
      // Non-JSON response fallback
    }
    throw new Error(errorMsg);
  }

  const text = await res.text();
  if (!text) return {} as T;

  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Error(`Invalid JSON payload received from server.`);
  }
}

export async function sentinelFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const sentinelPath = path.startsWith("/api/sentinel")
    ? path
    : `/api/sentinel/v1${path.startsWith('/') ? path : '/' + path}`;
  return secureFetch<T>(sentinelPath, init);
}
