/**
 * Centralized API client for Shield AI.
 * Handles base URL injection for both web and standalone desktop (Tauri) environments.
 */

const getBaseUrl = (): string => {
  if (typeof window === 'undefined') {
    return process.env.BACKEND_URL || "http://127.0.0.1:8000";
  }

  // Check if running inside Tauri
  // @ts-ignore
  if (window.__TAURI__) {
    // Standalone desktop mode: sidecar backend usually runs on 8000
    // In future, this could be read from a Tauri config
    return 'http://127.0.0.1:8000';
  }

  // Web mode: use local proxy or direct env var
  return '';
};

export async function secureFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const baseUrl = getBaseUrl();
  const fullUrl = url.startsWith('http') ? url : `${baseUrl}${url}`;
  
  const res = await fetch(fullUrl, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!res.ok) {
    let errorMsg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      errorMsg = err.detail || err.error || errorMsg;
    } catch {
      // Non-JSON error
    }
    throw new Error(errorMsg);
  }

  return res.json();
}
