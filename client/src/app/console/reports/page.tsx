"use client";

import { useEffect, useState } from "react";
import { Download, FileText, Calendar, AlertTriangle, X } from "lucide-react";
import { toast } from "sonner";

import { sentinelFetch } from "../_lib/api";
import { getApiBaseUrl, secureFetch } from "@/lib/api";
import { PageHeader, GhostButton } from "../_components/PageHeader";

interface DeviceStats {
  total?: number;
  totalDevices?: number;
  online?: number;
  onlineDevices?: number;
  offline?: number;
  offlineDevices?: number;
  stale?: number;
  staleDevices?: number;
  totalIncidents?: number;
  byPlatform?: Array<{ platform: string; count: number }>;
}

const REPORT_LIST = [
  {
    id: "weekly-summary",
    name: "Weekly executive summary",
    description: "Incident counts, top users, fleet posture trend.",
    cadence: "Monday 06:00",
    path: "/api/sentinel/v1/reports/weekly-summary.pdf",
    filename: "sentinel-weekly-summary.pdf",
  },
  {
    id: "compliance-soc2",
    name: "SOC2 control evidence",
    description: "Audit trail, policy versions, agent coverage.",
    cadence: "Quarterly",
    path: "/api/sentinel/v1/reports/compliance.pdf",
    filename: "sentinel-compliance.pdf",
  },
  {
    id: "incident-detail",
    name: "Incident detail export",
    description: "All incidents in window, with evidence snippets (CSV).",
    cadence: "On demand",
    path: "/api/sentinel/v1/reports/incidents.csv",
    filename: "sentinel-incidents.csv",
  },
];

export default function ReportsPage() {
  const [stats, setStats] = useState<DeviceStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [reportSchedule, setReportSchedule] = useState("weekly_monday_0600");
  const [savingSchedule, setSavingSchedule] = useState(false);

  useEffect(() => {
    sentinelFetch<DeviceStats>("/devices/stats")
      .then(setStats)
      .catch((e) => setError(e?.message ?? "Failed to load stats"));

    secureFetch<{ reportSchedule?: string }>("/api/v1/settings")
      .then((s) => {
        if (s.reportSchedule) setReportSchedule(s.reportSchedule);
      })
      .catch(() => {});
  }, []);

  const handleDownload = async (path: string, filename: string) => {
    setDownloading(filename);
    try {
      const baseUrl = getApiBaseUrl();
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${baseUrl}${path}`, {
        credentials: "include",
        headers,
      });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${filename}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to download report");
    } finally {
      setDownloading(null);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      await secureFetch("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify({ reportSchedule }),
      });
      toast.success("Report schedule updated");
      setScheduleOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setSavingSchedule(false);
    }
  };

  const totalDevices = stats?.totalDevices ?? stats?.total ?? 0;
  const onlineDevices = stats?.onlineDevices ?? stats?.online ?? 0;
  const staleDevices = stats?.staleDevices ?? stats?.stale ?? 0;
  const totalIncidents = stats?.totalIncidents ?? 0;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Scheduled and ad-hoc reporting for executives, audit, and operations."
        actions={
          <GhostButton onClick={() => setScheduleOpen(true)}>
            <Calendar size={16} /> Schedule
          </GhostButton>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KpiCard label="Devices" value={totalDevices} />
        <KpiCard label="Online" value={onlineDevices} />
        <KpiCard label="Stale" value={staleDevices} />
        <KpiCard label="Incidents (rolling)" value={totalIncidents} />
      </div>

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <section className="tac-card overflow-hidden">
        <div className="p-4 border-b border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container-low)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-[var(--tac-primary)]" />
            <h3 className="tac-h3">Available reports</h3>
          </div>
          <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">
            Schedule: <span className="tac-mono">{reportSchedule}</span>
          </span>
        </div>
        <ul className="divide-y divide-[var(--tac-outline-variant)]/40">
          {REPORT_LIST.map((r) => (
            <li key={r.id} className="p-4 flex items-start gap-4 hover:bg-[var(--tac-surface-container-high)]/50 transition-colors">
              <FileText size={18} className="text-[var(--tac-on-surface-variant)] mt-1 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-[var(--tac-on-surface)]">{r.name}</div>
                <div className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{r.description}</div>
                <div className="tac-label-caps text-[var(--tac-on-surface-variant)] mt-2">Cadence · {r.cadence}</div>
              </div>
              <button
                type="button"
                disabled={downloading === r.filename}
                onClick={() => void handleDownload(r.path, r.filename)}
                className="px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface)] hover:bg-[var(--tac-surface-container-high)] text-sm flex items-center gap-2 self-center cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Download size={14} /> {downloading === r.filename ? "Downloading..." : "Download"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {scheduleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setScheduleOpen(false)} />
          <form
            onSubmit={handleSaveSchedule}
            className="relative tac-card w-full max-w-md p-6 shadow-2xl space-y-4 bg-[var(--tac-surface)] border border-[var(--tac-outline-variant)] rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--tac-outline-variant)] pb-3">
              <h4 className="tac-h3 flex items-center gap-2">
                <Calendar size={16} className="text-[var(--tac-primary)]" /> Report Delivery Schedule
              </h4>
              <button type="button" onClick={() => setScheduleOpen(false)} className="text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-on-surface)]">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block tac-label-caps mb-1.5">Cadence</label>
              <select
                value={reportSchedule}
                onChange={(e) => setReportSchedule(e.target.value)}
                className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
              >
                <option value="daily_0600">Daily · 06:00 UTC</option>
                <option value="weekly_monday_0600">Weekly · Monday 06:00 UTC</option>
                <option value="monthly_1st_0600">Monthly · 1st 06:00 UTC</option>
                <option value="manual">On-demand only</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <GhostButton onClick={() => setScheduleOpen(false)}>Cancel</GhostButton>
              <button
                type="submit"
                disabled={savingSchedule}
                className="bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold px-4 py-2 rounded hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingSchedule ? "Saving..." : "Save schedule"}
              </button>
            </div>
          </form>
        </div>
      )}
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
