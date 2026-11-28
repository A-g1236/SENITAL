"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Search, Activity, Crosshair, Clock } from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, RiskBadge, Skeleton } from "../components";
import { cn } from "@/lib/utils";
import { sentinelFetch } from "./api";
import type { SentinelTimeline, SentinelCluster, SentinelIncident } from "./types";

type CorrelateBy = "destination" | "username" | "hostname" | "incidentType";

function riskLevel(score: number): "critical" | "high" | "medium" | "low" {
  if (score >= 80) return "critical";
  if (score >= 60) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export default function SentinelForensicsView() {
  const [username, setUsername] = useState("");
  const [timeline, setTimeline] = useState<SentinelTimeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [by, setBy] = useState<CorrelateBy>("destination");
  const [clusters, setClusters] = useState<SentinelCluster[]>([]);
  const [clustersLoading, setClustersLoading] = useState(true);

  // Activity tracking state
  const [activities, setActivities] = useState<Array<{ id?: string; timestamp?: string; appName?: string; windowTitle?: string; url?: string; durationSeconds?: number }>>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  // Auto-load clusters once on mount and on `by` change
  useEffect(() => {
    let cancelled = false;
    const loadClusters = async () => {
      setClustersLoading(true);
      try {
        const d = await sentinelFetch<{ clusters: SentinelCluster[] }>(`/forensics/correlate?by=${by}`);
        if (!cancelled) setClusters(d.clusters);
      } catch (e) {
        if (!cancelled) toast.error((e as Error).message);
      } finally {
        if (!cancelled) setClustersLoading(false);
      }
    };
    const id = requestAnimationFrame(() => {
      void loadClusters();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [by]);

  const fetchTimeline = async () => {
    if (!username.trim()) return;
    setTimelineLoading(true);
    setActivitiesLoading(true);
    try {
      const d = await sentinelFetch<SentinelTimeline>(`/forensics/users/${encodeURIComponent(username.trim())}/timeline`);
      setTimeline(d);
      const acts = await sentinelFetch<{ activities: Array<{ id?: string; timestamp?: string; appName?: string; windowTitle?: string; url?: string; durationSeconds?: number }> }>(`/forensics/users/${encodeURIComponent(username.trim())}/activity`);
      setActivities(acts.activities || []);
    } catch (e) {
      toast.error((e as Error).message);
      setTimeline(null);
      setActivities([]);
    } finally {
      setTimelineLoading(false);
      setActivitiesLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      {/* Timeline lookup */}
      <Panel title="User Timeline" icon={<Activity className="w-3.5 h-3.5" />} badge={timeline ? `${timeline.summary.totalIncidents}` : "—"}>
        <div className="flex items-center gap-3 mb-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchTimeline()}
              placeholder="username (e.g. j.smith)"
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-9 py-2 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"
            />
          </div>
          <button onClick={fetchTimeline} disabled={!username.trim() || timelineLoading}
            className="px-4 py-2 bg-slate-900 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-slate-800 disabled:opacity-50">
            {timelineLoading ? "Loading…" : "Lookup"}
          </button>
        </div>

        {timelineLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : !timeline ? (
          <EmptyState icon={<Activity className="w-6 h-6" />} title="No user selected" description="Enter a username and press Lookup to see their incident timeline and finding pattern." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <SummaryCard label="Total" value={String(timeline.summary.totalIncidents)} />
              <SummaryCard label="Blocked" value={String(timeline.summary.blocked)} />
              <SummaryCard label="User risk" value={String(timeline.user.riskScore)} />
              <SummaryCard label="Top finding" value={timeline.summary.topFindings[0]?.[0] ?? "—"} />
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200">
                  {["Time", "Source", "Destination", "Risk", "Status"].map((h) => (
                    <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timeline.timeline.slice(0, 25).map((i: SentinelIncident) => (
                  <tr key={i.id}>
                    <td className="py-2 pr-4 text-[11px] font-mono text-slate-500">{new Date(i.timestamp).toLocaleString()}</td>
                    <td className="py-2 pr-4 text-[11px] text-slate-600">{i.source}</td>
                    <td className="py-2 pr-4 text-[11px] font-mono text-slate-500 max-w-[180px] truncate">{i.destination}</td>
                    <td className="py-2 pr-4"><RiskBadge level={riskLevel(i.riskScore)} /></td>
                    <td className="py-2 text-[10px] font-bold uppercase tracking-wider">
                      <span className={i.blocked ? "text-rose-500" : "text-amber-500"}>{i.blocked ? "blocked" : "logged"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Activity Timeline */}
      {timeline && (
        <Panel title="Continuous Activity Tracking" icon={<Clock className="w-3.5 h-3.5" />} badge={`${activities.length} records`}>
          {activitiesLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : activities.length === 0 ? (
            <EmptyState icon={<Clock className="w-6 h-6" />} title="No activity" description="No continuous activity telemetry found for this user." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    {["Time", "App", "Window Title", "URL", "Duration"].map((h) => (
                      <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activities.map((a, idx) => (
                    <tr key={a.id || idx}>
                      <td className="py-2 pr-4 text-[11px] font-mono text-slate-500 whitespace-nowrap">{a.timestamp ? new Date(a.timestamp).toLocaleString() : "—"}</td>
                      <td className="py-2 pr-4 text-[11px] font-medium text-slate-700 whitespace-nowrap">{a.appName || "Unknown"}</td>
                      <td className="py-2 pr-4 text-[11px] text-slate-600 max-w-[200px] truncate">{a.windowTitle || "—"}</td>
                      <td className="py-2 pr-4 text-[11px] text-slate-500 max-w-[200px] truncate">{a.url || "—"}</td>
                      <td className="py-2 text-[11px] font-mono text-slate-500 tabular-nums">{a.durationSeconds}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* Correlate */}
      <Panel
        title="Incident Correlation"
        icon={<Crosshair className="w-3.5 h-3.5" />}
        badge={`${clusters.length} clusters`}
      >
        <div className="flex items-center gap-2 mb-4">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Group by</span>
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
            {(["destination", "username", "hostname", "incidentType"] as const).map((opt) => (
              <button
                key={opt}
                onClick={() => setBy(opt)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
                  by === opt ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-500",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
        {clustersLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : clusters.length === 0 ? (
          <EmptyState icon={<Crosshair className="w-6 h-6" />} title="No clusters" description="Sentinel needs at least a few incidents to correlate. Try again after the agent has reported." />
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200">
                {["Key", "Count", "Total Risk", "Avg", "Blocked"].map((h) => (
                  <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clusters.slice(0, 25).map((c) => (
                <tr key={c.key}>
                  <td className="py-2 pr-4 text-[11px] font-mono text-slate-700 max-w-[260px] truncate">{c.key}</td>
                  <td className="py-2 pr-4 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">{c.count ?? 0}</td>
                  <td className="py-2 pr-4 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">{c.totalRisk ?? 0}</td>
                  <td className="py-2 pr-4 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">{(c.avgRisk ?? 0).toFixed(1)}</td>
                  <td className="py-2 text-[11px] font-mono text-rose-500 tabular-nums">{c.blocked ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </motion.div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">{label}</div>
      <div className="text-lg font-bold text-slate-800 tabular-nums">{value}</div>
    </div>
  );
}
