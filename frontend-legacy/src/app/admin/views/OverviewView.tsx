"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ShieldCheck,
  Users as UsersIcon,
  Monitor,
  Database,
  TrendingUp,
} from "lucide-react";
import {
  Panel,
  StatCard,
  StatSkeleton,
  Skeleton,
  EmptyState,
  RiskBadge,
} from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { relativeTime } from "@/lib/utils";
import type { DashboardStats, Incident } from "@/lib/types";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export default function OverviewView() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [s, i] = await Promise.all([
          apiFetch<DashboardStats>("/api/v1/stats"),
          apiFetch<{ incidents: Incident[] }>("/api/v1/incidents?limit=8"),
        ]);
        if (!mounted) return;
        setStats(s);
        setIncidents(i.incidents);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-6"
    >
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {loading || !stats ? (
          Array.from({ length: 6 }).map((_, i) => <StatSkeleton key={i} />)
        ) : (
          <>
            <StatCard
              icon={<AlertTriangle className="w-4 h-4" />}
              label="24h Incidents"
              value={stats.incidents24h.toLocaleString()}
              trend="last 24 hours"
              sparkData={stats.sparkline}
              color="#ef4444"
            />
            <StatCard
              icon={<ShieldCheck className="w-4 h-4" />}
              label="Blocked"
              value={stats.blockedTotal.toLocaleString()}
              trend="prevented exfil"
              trendDir="up"
              color="#10b981"
            />
            <StatCard
              icon={<TrendingUp className="w-4 h-4" />}
              label="Avg Risk"
              value={stats.avgRiskScore.toFixed(1)}
              trend="across endpoints"
              color="#f59e0b"
            />
            <StatCard
              icon={<Database className="w-4 h-4" />}
              label="Total Incidents"
              value={stats.totalIncidents.toLocaleString()}
              trend="all-time"
              color="#3b82f6"
            />
            <StatCard
              icon={<Monitor className="w-4 h-4" />}
              label="Endpoints"
              value={stats.activeEndpoints.toLocaleString()}
              trend={`${stats.totalUsers} users`}
              color="#8b5cf6"
            />
            <StatCard
              icon={<UsersIcon className="w-4 h-4" />}
              label="Monitored Users"
              value={stats.totalUsers.toLocaleString()}
              trend="active"
              color="#06b6d4"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Incidents feed */}
        <div className="lg:col-span-8">
          <Panel
            title="Recent Incidents"
            badge="LIVE"
            icon={<Activity className="w-3.5 h-3.5" />}
          >
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : incidents.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="w-6 h-6" />}
                title="No incidents detected"
                description="Endpoint agents are reporting in normally. Incidents appear here when sensitive data is detected."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {incidents.map((e) => (
                  <div key={e.id} className="flex items-center gap-4 py-3">
                    <div className="text-[10px] font-mono text-slate-400 w-20 tabular-nums shrink-0">
                      {relativeTime(e.timestamp)}
                    </div>
                    <RiskBadge score={e.riskScore} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-700 truncate">
                        {e.username} → {e.destination}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {e.findings.map((f) => `${f.type}×${f.count}`).join(" · ") ||
                          e.contentSnippet}
                      </div>
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider shrink-0">
                      {e.blocked ? (
                        <span className="text-rose-600">blocked</span>
                      ) : (
                        <span className="text-amber-600">logged</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* Top risky users */}
        <div className="lg:col-span-4">
          <Panel
            title="Top Risk Users"
            badge={`${stats?.topUsers.length ?? 0}`}
            icon={<UsersIcon className="w-3.5 h-3.5" />}
          >
            {loading || !stats ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : stats.topUsers.length === 0 ? (
              <EmptyState
                icon={<UsersIcon className="w-6 h-6" />}
                title="No risk data"
                description="User risk scores accumulate as incidents occur."
              />
            ) : (
              <div className="space-y-3">
                {stats.topUsers.map((u) => (
                  <div key={u.username} className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-semibold shrink-0">
                      {u.username[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-700 truncate">{u.username}</div>
                      <div className="text-[10px] text-slate-400">{u.incidents} incidents</div>
                    </div>
                    <RiskBadge score={u.risk} />
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* By type chart */}
      <Panel
        title="Incidents by Type"
        badge="LAST 7D"
        icon={<TrendingUp className="w-3.5 h-3.5" />}
      >
        {loading || !stats ? (
          <Skeleton className="h-48 w-full" />
        ) : stats.byType.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="w-6 h-6" />}
            title="No data"
            description="Insufficient incidents for trend analysis."
          />
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byType} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="type" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                />
                <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </motion.div>
  );
}
