import { sentinelFetch as fetchHelper } from "@/lib/api";

export async function sentinelFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return fetchHelper<T>(path, init);
}
