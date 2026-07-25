"use client";
import React from "react";
import { cn } from "@/lib/utils";
import { ShieldCheck, KeyRound } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area } from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

// ── Skeleton Loader ──
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-slate-200/60 dark:bg-slate-800", className)} />;
}

export function StatSkeleton() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 shadow-sm">
      <Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-16" />
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }: { cols?: number }) {
  return <tr>{Array.from({ length: cols }).map((_, i) => <td key={i} className="py-3.5 pr-4"><Skeleton className="h-4 w-full max-w-[120px]" /></td>)}</tr>;
}

// ── Empty State ──
export function EmptyState({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4 text-slate-400">{icon}</div>
      <h3 className="text-sm font-bold text-slate-600 dark:text-slate-300 mb-1">{title}</h3>
      <p className="text-[12px] text-slate-400 dark:text-slate-500 max-w-sm leading-relaxed">{description}</p>
    </div>
  );
}

// ── Panel ──
export function Panel({ title, badge, icon, children }: { title: string; badge?: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-xl overflow-hidden shadow-sm">
      {title && (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-850/50">
          <div className="flex items-center gap-2">{icon && <span className="text-slate-400">{icon}</span>}<h3 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{title}</h3></div>
          {badge && <span className="text-[9px] font-bold px-2.5 py-1 rounded bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-450 uppercase tracking-widest border border-slate-200 dark:border-slate-800 shadow-sm">{badge}</span>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

// ── Stat Card ──
export function StatCard({ icon, label, value, trend, trendDir, sparkData = [], color }: {
  icon: React.ReactNode; label: string; value: string; trend: string; trendDir: "up"|"down"|"neutral"; sparkData?: {v:number}[]; color: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-xl p-5 relative overflow-hidden group hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all">
      <div className="flex items-center gap-2 text-slate-400 mb-2">{icon}<span className="text-[10px] font-bold uppercase tracking-widest">{label}</span></div>
      <div className="text-[26px] font-bold font-mono tracking-tight text-slate-900 dark:text-slate-100 mb-1 tabular-nums">{value}</div>
      <div className={cn("text-[10px] font-bold flex items-center gap-1", trendDir==="up"?"text-emerald-600":trendDir==="down"?"text-rose-600":"text-slate-500")}>
        {trendDir==="up"&&<TrendingUp className="w-3 h-3"/>}{trendDir==="down"&&<TrendingDown className="w-3 h-3"/>}{trendDir==="neutral"&&<Minus className="w-3 h-3"/>}{trend}
      </div>
      {sparkData.length > 0 && <div className="absolute bottom-0 right-0 w-24 h-12 opacity-10 group-hover:opacity-20 transition-opacity">
        <ResponsiveContainer width="100%" height="100%"><AreaChart data={sparkData}><defs><linearGradient id={`g-${label.replace(/\s/g,"")}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.4}/><stop offset="100%" stopColor={color} stopOpacity={0}/></linearGradient></defs><Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#g-${label.replace(/\s/g,"")})`} dot={false}/></AreaChart></ResponsiveContainer>
      </div>}
    </div>
  );
}

// ── Risk Badge ──
export function RiskBadge({ level }: { level: string }) {
  return <span className={cn("text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider flex-shrink-0 border",
    level==="critical"?"bg-rose-50 text-rose-600 border-rose-200":level==="high"?"bg-orange-50 text-orange-600 border-orange-200":level==="medium"?"bg-amber-50 text-amber-600 border-amber-200":"bg-emerald-50 text-emerald-600 border-emerald-200"
  )}>{level}</span>;
}
