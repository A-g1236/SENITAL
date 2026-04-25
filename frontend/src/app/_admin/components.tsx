"use client";
import React from "react";
import { cn } from "@/lib/utils";
import { ShieldCheck, KeyRound } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area } from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

// ── Skeleton Loader ──
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-zinc-800/60", className)} />;
}

export function StatSkeleton() {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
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
      <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-600">{icon}</div>
      <h3 className="text-sm font-bold text-zinc-400 mb-1">{title}</h3>
      <p className="text-[12px] text-zinc-600 max-w-sm leading-relaxed">{description}</p>
    </div>
  );
}

// ── Panel ──
export function Panel({ title, badge, icon, children }: { title: string; badge: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
      {title && (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800/70">
          <div className="flex items-center gap-2">{icon && <span className="text-zinc-600">{icon}</span>}<h3 className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">{title}</h3></div>
          {badge && <span className="text-[9px] font-bold px-2.5 py-1 rounded bg-zinc-800 text-zinc-500 uppercase tracking-widest border border-zinc-700/50">{badge}</span>}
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
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 relative overflow-hidden group hover:border-zinc-700 transition-all">
      <div className="flex items-center gap-2 text-zinc-600 mb-2">{icon}<span className="text-[10px] font-bold uppercase tracking-widest">{label}</span></div>
      <div className="text-[26px] font-bold font-mono tracking-tight text-zinc-100 mb-1 tabular-nums">{value}</div>
      <div className={cn("text-[10px] font-bold flex items-center gap-1", trendDir==="up"?"text-emerald-400":trendDir==="down"?"text-rose-400":"text-zinc-600")}>
        {trendDir==="up"&&<TrendingUp className="w-3 h-3"/>}{trendDir==="down"&&<TrendingDown className="w-3 h-3"/>}{trendDir==="neutral"&&<Minus className="w-3 h-3"/>}{trend}
      </div>
      {sparkData.length > 0 && <div className="absolute bottom-0 right-0 w-24 h-12 opacity-20 group-hover:opacity-40 transition-opacity">
        <ResponsiveContainer width="100%" height="100%"><AreaChart data={sparkData}><defs><linearGradient id={`g-${label.replace(/\s/g,"")}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.4}/><stop offset="100%" stopColor={color} stopOpacity={0}/></linearGradient></defs><Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#g-${label.replace(/\s/g,"")})`} dot={false}/></AreaChart></ResponsiveContainer>
      </div>}
    </div>
  );
}

// ── Risk Badge ──
export function RiskBadge({ level }: { level: string }) {
  return <span className={cn("text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider flex-shrink-0",
    level==="critical"?"bg-rose-500/10 text-rose-400 border border-rose-500/20":level==="high"?"bg-orange-500/10 text-orange-400 border border-orange-500/20":level==="medium"?"bg-amber-500/10 text-amber-400 border border-amber-500/20":"bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
  )}>{level}</span>;
}
