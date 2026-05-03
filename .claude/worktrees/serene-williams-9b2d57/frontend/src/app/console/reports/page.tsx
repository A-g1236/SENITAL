"use client";

import { useEffect, useState } from "react";
import { Download, FileText, Calendar, AlertTriangle } from "lucide-react";

import { sentinelFetch } from "../_lib/api";
import { PageHeader, GhostButton } from "../_components/PageHeader";

interface DeviceStats {
  total: number;
  online: number;
  offline: number;
  stale: number;
  totalIncidents: number;
  byPlatform?: Array<{ platform: string; count: number }>;
}

const REPORT_LIST = [
  { id: "weekly-summary", name: "Weekly executive summary", description: "Incident counts, top users, fleet posture trend.", cadence: "Monday 06:00", endpoint: "/reports/weekly-summary.pdf" },
  { id: "compliance-soc2", name: "SOC2 control evidence", description: "Audit trail, policy versions, agent coverage.", cadence: "Quarterly", endpoint: "/reports/weekly-summary.pdf" },
  { id: "fleet-roster", name: "Fleet roster", description: "Agent inventory with versions and last seen.", cadence: "On demand", endpoint: "/reports/weekly-summary.pdf" },
  { id: "incident-detail", name: "Incident detail export", description: "All incidents in window, with evidence snippets.", cadence: "On demand", endpoint: "/reports/weekly-summary.pdf" },
];

export default function ReportsPage() {
  const [stats, setStats] = useState<DeviceStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    sentinelFetch<DeviceStats>("/devices/stats")
      .then(setStats)
      .catch((e) => setError(e?.message ?? "Failed to load stats"));
  }, []);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Scheduled and ad-hoc reporting for executives, audit, and operations."
        actions={<GhostButton><Calendar size={16} /> Schedule</GhostButton>}
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KpiCard label="Devices" value={stats?.total ?? 0} />
        <KpiCard label="Online" value={stats?.online ?? 0} />
        <KpiCard label="Stale" value={stats?.stale ?? 0} />
        <KpiCard label="Incidents (rolling)" value={stats?.totalIncidents ?? 0} />
      </div>

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <section className="tac-card overflow-hidden">
        <div className="p-4 border-b border-white/10 bg-[var(--tac-surface-container-low)] flex items-center gap-2">
          <FileText size={18} className="text-[var(--tac-primary)]" />
          <h3 className="tac-h3">Available reports</h3>
        </div>
        <ul className="divide-y divide-white/5">
          {REPORT_LIST.map((r) => (
            <li key={r.id} className="p-4 flex items-start gap-4 hover:bg-white/5">
              <FileText size={18} className="text-[var(--tac-on-surface-variant)] mt-1" />
              <div className="flex-1">
                <div className="font-medium text-[var(--tac-on-surface)]">{r.name}</div>
                <div className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{r.description}</div>
                <div className="tac-label-caps text-[var(--tac-on-surface-variant)] mt-2">Cadence · {r.cadence}</div>
              </div>
              <a
                href={`/api/sentinel/v1${r.endpoint}`}
                className="px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] hover:bg-white/5 text-sm flex items-center gap-2 self-center"
              >
                <Download size={14} /> Download
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function KpiCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="tac-card-low p-4">
      <span className="tac-label-caps text-[var(--tac-on-surface-variant)]">{label}</span>
      <div className="tac-h2 text-[var(--tac-on-surface)] mt-1">{value}</div>
    </div>
  );
}
