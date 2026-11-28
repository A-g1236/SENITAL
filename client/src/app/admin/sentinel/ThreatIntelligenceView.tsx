"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import { Activity, Globe, Crosshair, AlertTriangle, ShieldCheck } from "lucide-react";
import { Panel, Skeleton, EmptyState } from "../components";
import { sentinelFetch } from "./api";
import type { SentinelIncident, SentinelStats } from "./types";

interface ShadowAIEntry {
  id: string;
  name: string;
  domains: string[];
  riskLevel: string;
  blocked: boolean;
  detections: number;
  lastDetectedAt: string | null;
}

export default function ThreatIntelligenceView() {
  const [incidents, setIncidents] = useState<SentinelIncident[]>([]);
  const [stats, setStats] = useState<SentinelStats | null>(null);
  const [shadowApps, setShadowApps] = useState<ShadowAIEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadLive() {
      try {
        const [incRes, statRes, saiRes] = await Promise.all([
          sentinelFetch<{ incidents: SentinelIncident[] }>("/incidents?limit=200"),
          sentinelFetch<SentinelStats>("/stats"),
          sentinelFetch<{ apps: ShadowAIEntry[] }>("/shadow-ai/catalog"),
        ]);
        if (!active) return;
        setIncidents(incRes.incidents || []);
        setStats(statRes);
        setShadowApps(saiRes.apps || []);
      } catch (err) {
        console.error("Threat intel load error:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLive();
    const timer = setInterval(loadLive, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const chartData = useMemo(() => {
    const byDay: Record<string, { date: string; blocked: number; logged: number; total: number }> = {};
    for (const inc of incidents) {
      const label = new Date(inc.timestamp).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      if (!byDay[label]) byDay[label] = { date: label, blocked: 0, logged: 0, total: 0 };
      if (inc.blocked) byDay[label].blocked += 1;
      else byDay[label].logged += 1;
      byDay[label].total += 1;
    }
    return Object.values(byDay).slice(-14);
  }, [incidents]);

  const criticalCount = incidents.filter((i) => i.riskScore >= 80).length;
  const blockedDomainsCount = shadowApps.filter((a) => a.blocked).reduce((s, a) => s + a.domains.length, 0);
  const threatLevel =
    criticalCount >= 5 ? "CRITICAL" : criticalCount >= 1 ? "ELEVATED" : "GUARDED";

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900/50 dark:to-slate-800/50 rounded-xl p-6 border border-slate-200 dark:border-border shadow-sm relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <Globe className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              Live Threat &amp; Shadow AI Intelligence
            </h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-300 max-w-2xl mb-6">
            Real-time telemetry aggregated from endpoint DLP sensors, Shadow AI domain blocks, and gateway redaction events.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Threat Posture</div>
              <div className="text-2xl font-bold text-amber-500">{threatLevel}</div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Blocked Attempts</div>
              <div className="text-2xl font-bold tabular-nums text-slate-800 dark:text-white">
                {stats?.blockedTotal ?? 0}
              </div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Blocked AI Domains</div>
              <div className="text-2xl font-bold tabular-nums text-slate-800 dark:text-white">
                {blockedDomainsCount}
              </div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Avg Risk Score</div>
              <div className="text-2xl font-bold tabular-nums text-emerald-600">
                {stats?.avgRiskScore ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Live Incident Trend" icon={<Activity className="w-3.5 h-3.5" />}>
          {loading ? (
            <div className="h-64 flex items-center justify-center">
              <Skeleton className="w-full h-full rounded-lg" />
            </div>
          ) : chartData.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-6 h-6" />}
              title="No threat events recorded yet"
              description="Trend charts populate automatically as endpoint agents report DLP or Shadow AI detections."
            />
          ) : (
            <div className="h-64 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="total" stroke="#ef4444" fillOpacity={1} fill="url(#colorTotal)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Blocked vs Logged Detections" icon={<Crosshair className="w-3.5 h-3.5" />}>
          {loading ? (
            <div className="h-64 flex items-center justify-center">
              <Skeleton className="w-full h-full rounded-lg" />
            </div>
          ) : chartData.length === 0 ? (
            <EmptyState
              icon={<Crosshair className="w-6 h-6" />}
              title="No enforcement breakdown yet"
              description="Blocked vs logged detections will appear here once events arrive."
            />
          ) : (
            <div className="h-64 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "10px" }} />
                  <Bar dataKey="blocked" stackId="a" fill="#ef4444" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="logged" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Detected Shadow AI Services & Live Indicators" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
        {incidents.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6" />}
            title="No active indicators"
            description="No live Shadow AI or data exfiltration indicators have been triggered yet."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {incidents.slice(0, 8).map((inc) => (
              <div key={inc.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      inc.riskScore >= 80
                        ? "bg-rose-500"
                        : inc.riskScore >= 60
                        ? "bg-amber-500"
                        : "bg-blue-500"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 font-mono truncate">
                      {inc.destination || inc.source} — {inc.incidentType}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {inc.username}@{inc.hostname} · Risk {inc.riskScore}/100
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-4">
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      inc.blocked ? "text-rose-500" : "text-amber-500"
                    }`}
                  >
                    {inc.blocked ? "Blocked" : "Logged"}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {new Date(inc.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </motion.div>
  );
}
