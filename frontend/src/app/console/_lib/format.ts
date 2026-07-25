// Display helpers shared across console pages.

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const sec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 0) return "just now";
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function bytes(b: number | null | undefined): string {
  if (!b || b < 0) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1_048_576) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1_073_741_824) return `${(b / 1_048_576).toFixed(1)} MB`;
  return `${(b / 1_073_741_824).toFixed(2)} GB`;
}

export function pct(n: number | null | undefined, decimals = 1): string {
  if (n == null) return "—";
  return `${n.toFixed(decimals)}%`;
}

export function osLabel(os: string | null | undefined): string {
  switch ((os ?? "").toLowerCase()) {
    case "windows": return "Windows";
    case "macos":
    case "darwin": return "macOS";
    case "linux": return "Linux";
    default: return os || "—";
  }
}

export function severityClass(sev: string): string {
  switch (sev.toLowerCase()) {
    case "critical":
    case "high": return "tac-sev-critical";
    case "medium": return "tac-sev-high";
    case "low": return "tac-sev-medium";
    default: return "tac-sev-low";
  }
}
