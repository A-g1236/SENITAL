import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toString();
}

export function relativeTime(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString();
}

export function riskColor(score: number): { bg: string; text: string; border: string; label: string } {
  if (score >= 80) return { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200", label: "critical" };
  if (score >= 60) return { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", label: "high" };
  if (score >= 30) return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", label: "medium" };
  return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", label: "low" };
}
