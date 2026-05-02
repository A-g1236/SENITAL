"use client";

import React from "react";
import { cn, riskColor } from "@/lib/utils";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area } from "recharts";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-slate-200/60", className)} />;
}

export function StatSkeleton() {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-sm">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }: { cols?: number }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-3.5 pr-4">
          <Skeleton className="h-4 w-full max-w-[120px]" />
        </td>
      ))}
    </tr>
  );
}

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mb-4 text-slate-400">
        {icon}
      </div>
      <h3 className="text-sm font-bold text-slate-600 mb-1">{title}</h3>
      <p className="text-[12px] text-slate-400 max-w-sm leading-relaxed">{description}</p>
    </div>
  );
}

export function Panel({
  title,
  badge,
  icon,
  action,
  children,
}: {
  title?: string;
  badge?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      {title && (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            {icon && <span className="text-slate-400">{icon}</span>}
            <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">{title}</h3>
            {badge && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-white text-slate-500 uppercase tracking-widest border border-slate-200">
                {badge}
              </span>
            )}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  trend,
  trendDir = "neutral",
  sparkData = [],
  color = "#10b981",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  trend?: string;
  trendDir?: "up" | "down" | "neutral";
  sparkData?: { v: number }[];
  color?: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 relative overflow-hidden group hover:border-slate-300 hover:shadow-md transition-all">
      <div className="flex items-center gap-2 text-slate-400 mb-2">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
      </div>
      <div className="text-[26px] font-bold tracking-tight text-slate-900 mb-1 tabular-nums">{value}</div>
      {trend && (
        <div
          className={cn(
            "text-[10px] font-bold flex items-center gap-1",
            trendDir === "up"
              ? "text-emerald-600"
              : trendDir === "down"
                ? "text-rose-600"
                : "text-slate-500",
          )}
        >
          {trendDir === "up" && <TrendingUp className="w-3 h-3" />}
          {trendDir === "down" && <TrendingDown className="w-3 h-3" />}
          {trendDir === "neutral" && <Minus className="w-3 h-3" />}
          {trend}
        </div>
      )}
      {sparkData.length > 0 && (
        <div className="absolute bottom-0 right-0 w-24 h-12 opacity-15 group-hover:opacity-30 transition-opacity pointer-events-none">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id={`g-${label.replace(/\s/g, "")}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={color}
                strokeWidth={1.5}
                fill={`url(#g-${label.replace(/\s/g, "")})`}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function RiskBadge({ score }: { score: number }) {
  const c = riskColor(score);
  return (
    <span
      className={cn(
        "text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border tabular-nums inline-flex items-center gap-1",
        c.bg,
        c.text,
        c.border,
      )}
    >
      {c.label}
      <span className="opacity-60">·</span>
      {score}
    </span>
  );
}

export function StatusDot({
  status,
}: {
  status: "online" | "offline" | "stale" | "active" | "suspended";
}) {
  const colors: Record<string, string> = {
    online: "bg-emerald-500",
    active: "bg-emerald-500",
    stale: "bg-amber-500",
    offline: "bg-slate-300",
    suspended: "bg-rose-500",
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
      <span className={cn("w-1.5 h-1.5 rounded-full", colors[status])} />
      {status}
    </span>
  );
}
