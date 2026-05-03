"use client";

import { useEffect, useState } from "react";
import {
  ActivitySquare, AlertTriangle, ArrowDownRight, ArrowUpRight, Database,
  Download, RefreshCw, Server, ShieldCheck, Users as UsersIcon,
} from "lucide-react";

import { sentinelFetch } from "./_lib/api";
import { PageHeader, PrimaryButton, GhostButton } from "./_components/PageHeader";

interface DeviceStats {
  total: number;
  online: number;
  offline: number;
  stale: number;
  totalIncidents: number;
  byPlatform?: Array<{ platform: string; count: number }>;
  avgCpu?: number;
  avgMemory?: number;
}

interface IncidentRow {
  id: string;
  hostname: string;
  username: string;
  incident_type?: string;
  incidentType?: string;
  risk_score?: number;
  riskScore?: number;
  blocked?: boolean;
  timestamp?: string;
  source?: string;
}

const SEV_BUCKETS: Array<{ label: string; min: number; tone: string; bar: string }> = [
  { label: "Critical", min: 80, tone: "text-[var(--tac-error)]", bar: "bg-[var(--tac-error)]" },
  { label: "High",     min: 60, tone: "text-[var(--tac-tertiary)]", bar: "bg-[var(--tac-tertiary)]" },
  { label: "Medium",   min: 40, tone: "text-[var(--tac-primary)]", bar: "bg-[var(--tac-primary)]" },
  { label: "Low",      min:  0, tone: "text-[var(--tac-on-surface-variant)]", bar: "bg-[var(--tac-on-surface-variant)]" },
];

function StatCard({
  label, value, accent, icon: Icon, trend,
}: {
  label: string; value: string | number; accent: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  trend?: { delta: string; direction: "up" | "down"; tone: "good" | "bad" | "neutral" };
}) {
  return (
    <div className="tac-card-low p-4 relative overflow-hidden">
      <div className={`absolute top-0 left-0 w-1 h-full ${accent}`} />
      <div className="flex justify-between items-start mb-2">
        <span className="tac-body-sm uppercase tracking-wider text-[var(--tac-on-surface-variant)]">{label}</span>
        <Icon size={20} className="text-[var(--tac-primary)]" />
      </div>
      <div className="tac-h2">{value}</div>
      {trend && (
        <div className={`tac-body-sm mt-1 flex items-center gap-1 ${trend.tone === "good" ? "text-emerald-400" : trend.tone === "bad" ? "text-[var(--tac-error)]" : "text-[var(--tac-on-surface-variant)]"}`}>
          {trend.direction === "up" ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          <span>{trend.delta}</span>
        </div>
      )}
    </div>
  );
}

export default function ConsoleOverviewPage() {
  const [stats, setStats] = useState<DeviceStats | null>(null);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const [s, inc] = await Promise.all([
        sentinelFetch<DeviceStats>("/devices/stats"),
        sentinelFetch<{ incidents: IncidentRow[] }>("/incidents?limit=8").catch(() => ({ incidents: [] })),
      ]);
      setStats(s);
      setIncidents(inc.incidents ?? []);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load overview data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, []);

  const platformRows = stats?.byPlatform ?? [];
  const platformTotal = Math.max(1, platformRows.reduce((a, r) => a + r.count, 0));

  // Severity bucket roll-up across loaded incidents.
  const sevBuckets = SEV_BUCKETS.map((b) => {
    const count = incidents.filter((i) => {
      const score = i.risk_score ?? i.riskScore ?? 0;
      return score >= b.min && (b.label === "Low" || score < SEV_BUCKETS[SEV_BUCKETS.findIndex((x) => x.label === b.label) - 1].min);
    }).length;
    return { ...b, count };
  });

  return (
    <>
      <PageHeader
        title="Administrative Overview"
        description="Platform health, fleet posture, and active incident response."
        actions={
          <>
            <GhostButton><Download size={16} /> Export Report</GhostButton>
            <PrimaryButton onClick={load}><RefreshCw size={16} /> Refresh</PrimaryButton>
          </>
        }
      />

      {error && (
        <div className="tac-card-low p-4 border-[var(--tac-error)] flex items-center gap-3 text-[var(--tac-error)]">
          <AlertTriangle size={18} />
          <span className="tac-body-md">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="System Health" value={loading ? "…" : "99.98%"} accent="bg-emerald-500" icon={ShieldCheck} trend={{ delta: "0.02% 7d", direction: "up", tone: "good" }} />
        <StatCard label="Active Devices" value={stats?.total ?? 0} accent="bg-[var(--tac-primary)]" icon={Server} trend={{ delta: `${stats?.online ?? 0} online`, direction: "up", tone: "good" }} />
        <StatCard label="Avg CPU"        value={`${(stats?.avgCpu ?? 0).toFixed(1)}%`} accent="bg-[var(--tac-tertiary)]" icon={ActivitySquare} trend={{ delta: `${(stats?.avgMemory ?? 0).toFixed(1)}% mem`, direction: "up", tone: "neutral" }} />
        <StatCard label="Open Incidents" value={stats?.totalIncidents ?? 0} accent="bg-[var(--tac-error)]" icon={AlertTriangle} trend={{ delta: `${incidents.filter(i => i.blocked).length} blocked`, direction: "down", tone: "good" }} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Severity distribution */}
        <div className="lg:col-span-2 tac-card p-6 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="tac-h3">Incident severity</h3>
              <p className="tac-body-sm text-[var(--tac-on-surface-variant)]">Live roll-up across the most recent 8 events.</p>
            </div>
          </div>
          <div className="space-y-3">
            {sevBuckets.map((b) => {
              const total = Math.max(1, sevBuckets.reduce((a, x) => a + x.count, 0));
              const w = Math.round((b.count / total) * 100);
              return (
                <div key={b.label}>
                  <div className="flex justify-between mb-1">
                    <span className={`tac-body-md font-medium ${b.tone}`}>{b.label}</span>
                    <span className="tac-mono tac-body-sm text-[var(--tac-on-surface-variant)]">{b.count}</span>
                  </div>
                  <div className="h-2 bg-[var(--tac-surface-container-highest)] rounded-full overflow-hidden">
                    <div className={`h-full ${b.bar}`} style={{ width: `${w}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Platform breakdown */}
        <div className="tac-card p-6">
          <h3 className="tac-h3 mb-4">Devices by platform</h3>
          <div className="space-y-3">
            {platformRows.length === 0 && (
              <div className="tac-body-sm text-[var(--tac-on-surface-variant)]">No fleet data yet.</div>
            )}
            {platformRows.map((row) => (
              <div key={row.platform}>
                <div className="flex justify-between mb-1">
                  <span className="tac-body-md capitalize">{row.platform || "unknown"}</span>
                  <span className="tac-mono tac-body-sm text-[var(--tac-on-surface-variant)]">{row.count}</span>
                </div>
                <div className="h-1.5 bg-[var(--tac-surface-container-highest)] rounded-full overflow-hidden">
                  <div className="h-full bg-[var(--tac-primary)]" style={{ width: `${(row.count / platformTotal) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent incidents */}
      <div className="tac-card overflow-hidden">
        <div className="p-6 border-b border-white/10 flex justify-between items-center bg-[var(--tac-surface-container-low)]">
          <div className="flex items-center gap-3">
            <UsersIcon size={18} className="text-[var(--tac-primary)]" />
            <h3 className="tac-h3">Recent incidents</h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--tac-surface-container-highest)] tac-label-caps text-[var(--tac-on-surface-variant)] border-b border-white/10">
                <th className="p-3 font-semibold">Severity</th>
                <th className="p-3 font-semibold">User</th>
                <th className="p-3 font-semibold">Device</th>
                <th className="p-3 font-semibold">Type</th>
                <th className="p-3 font-semibold">Source</th>
                <th className="p-3 font-semibold text-right">Risk</th>
                <th className="p-3 font-semibold text-right">When</th>
              </tr>
            </thead>
            <tbody className="tac-body-md text-[var(--tac-on-surface)] divide-y divide-white/5">
              {loading && (
                <tr><td colSpan={7} className="p-4 text-center text-[var(--tac-on-surface-variant)]">Loading…</td></tr>
              )}
              {!loading && incidents.length === 0 && (
                <tr><td colSpan={7} className="p-4 text-center text-[var(--tac-on-surface-variant)]">No incidents in scope.</td></tr>
              )}
              {incidents.map((i) => {
                const score = i.risk_score ?? i.riskScore ?? 0;
                const tone = score >= 80 ? "tac-pill-error" : score >= 60 ? "tac-pill-stale" : score >= 40 ? "tac-pill-online" : "tac-pill-offline";
                return (
                  <tr key={i.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-3">
                      <span className={`tac-pill ${tone}`}>{score >= 80 ? "Critical" : score >= 60 ? "High" : score >= 40 ? "Medium" : "Low"}</span>
                    </td>
                    <td className="p-3">{i.username || "—"}</td>
                    <td className="p-3 tac-mono tac-body-sm">{i.hostname || "—"}</td>
                    <td className="p-3">{i.incident_type ?? i.incidentType ?? "—"}</td>
                    <td className="p-3 text-[var(--tac-on-surface-variant)]">{i.source || "—"}</td>
                    <td className="p-3 text-right tac-mono">{score}</td>
                    <td className="p-3 text-right text-[var(--tac-on-surface-variant)]">{i.timestamp ? new Date(i.timestamp).toLocaleTimeString() : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
