"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Filter, Lock, RefreshCw, Server, Shield, Trash2, Search, Plus, Eye, RotateCcw, AlertTriangle,
} from "lucide-react";

import { sentinelFetch } from "../_lib/api";
import { osLabel, relativeTime } from "../_lib/format";
import { PageHeader, PrimaryButton, GhostButton } from "../_components/PageHeader";

interface Device {
  id: string;
  hostname: string;
  username: string;
  os: string;
  osVersion?: string;
  ipAddress?: string;
  lastSeen?: string;
  status: "online" | "stale" | "offline" | string;
  cpuUsage?: number;
  memoryUsage?: number;
  diskUsage?: number;
  agentVersion?: string;
  incidentCount?: number;
  policyVersion?: string;
}

interface DevicesResponse {
  devices: Device[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_PILL: Record<string, string> = {
  online: "tac-pill-online",
  stale: "tac-pill-stale",
  offline: "tac-pill-offline",
};

function riskScore(d: Device): number {
  // Simple heuristic until the backend ships a proper risk model: weighted blend
  // of telemetry pressure + recent incident volume. Keeps the dashboard useful
  // even before security analytics are wired.
  const cpu = d.cpuUsage ?? 0;
  const mem = d.memoryUsage ?? 0;
  const inc = (d.incidentCount ?? 0) * 8;
  return Math.min(100, Math.round(cpu * 0.3 + mem * 0.3 + inc));
}

function riskClass(score: number): { bar: string; label: string; text: string } {
  if (score >= 80) return { bar: "bg-[var(--tac-error)]", label: "Critical", text: "text-[var(--tac-error)]" };
  if (score >= 60) return { bar: "bg-[var(--tac-tertiary)]", label: "High", text: "text-[var(--tac-tertiary)]" };
  if (score >= 40) return { bar: "bg-[var(--tac-primary)]", label: "Medium", text: "text-[var(--tac-primary)]" };
  return { bar: "bg-[var(--tac-on-surface-variant)]", label: "Low", text: "text-[var(--tac-on-surface-variant)]" };
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");
  const [status, setStatus] = useState("all");

  const load = async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (platform !== "all") params.set("platform", platform);
      if (status !== "all") params.set("status", status);
      params.set("pageSize", "50");
      const data = await sentinelFetch<DevicesResponse>(`/devices?${params.toString()}`);
      setDevices(data.devices ?? []);
      setTotal(data.total ?? 0);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load devices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [search, platform, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendCommand = async (deviceId: string, type: string) => {
    setBusy(deviceId + ":" + type);
    try {
      await sentinelFetch(`/devices/${deviceId}/command`, {
        method: "POST",
        body: JSON.stringify({ type, payload: {} }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Command failed");
    } finally {
      setBusy(null);
    }
  };

  const deleteDevice = async (deviceId: string) => {
    if (!confirm("Remove this device from the fleet?")) return;
    setBusy(deviceId + ":delete");
    try {
      await sentinelFetch(`/devices/${deviceId}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Delete failed");
    } finally {
      setBusy(null);
    }
  };

  const criticalCount = useMemo(
    () => devices.filter((d) => riskScore(d) >= 80).length,
    [devices],
  );

  return (
    <>
      <PageHeader
        title="Device Inventory"
        badge={`Total: ${total.toLocaleString()}`}
        description="Manage and monitor every endpoint connected to the secure perimeter."
        actions={
          <>
            <GhostButton onClick={load}><RefreshCw size={16} /> Refresh</GhostButton>
            <PrimaryButton><Plus size={16} /> Add device</PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 md:col-span-8 tac-card p-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--tac-outline)]" />
            <span className="tac-body-sm text-[var(--tac-on-surface-variant)] font-medium uppercase tracking-wider">Filters</span>
          </div>
          <div className="h-6 w-px bg-[var(--tac-outline-variant)]" />
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tac-outline)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hostname, IP, user…"
              className="bg-[var(--tac-surface-container)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] rounded text-sm py-1.5 pl-9 pr-3 focus:ring-1 focus:ring-[var(--tac-primary)] focus:border-[var(--tac-primary)] outline-none w-64"
            />
          </div>
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="bg-[var(--tac-surface-container)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] rounded text-sm py-1.5 pl-3 pr-8 outline-none"
          >
            <option value="all">All Operating Systems</option>
            <option value="windows">Windows</option>
            <option value="linux">Linux</option>
            <option value="macos">macOS</option>
            <option value="darwin">Darwin</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="bg-[var(--tac-surface-container)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] rounded text-sm py-1.5 pl-3 pr-8 outline-none"
          >
            <option value="all">Any Status</option>
            <option value="online">Online</option>
            <option value="stale">Stale</option>
            <option value="offline">Offline</option>
          </select>
          <button
            onClick={() => { setSearch(""); setPlatform("all"); setStatus("all"); }}
            className="ml-auto text-[var(--tac-primary)] hover:underline text-sm"
          >
            Clear filters
          </button>
        </div>

        <div className="col-span-12 md:col-span-4 tac-card p-4 flex items-center justify-between">
          <div>
            <p className="tac-label-caps text-[var(--tac-on-surface-variant)] mb-1">Critical risk devices</p>
            <div className="flex items-baseline gap-2">
              <span className="tac-h1 text-[var(--tac-error)]">{criticalCount}</span>
              <span className="text-[var(--tac-error)] tac-body-sm flex items-center gap-1">
                <AlertTriangle size={14} /> {criticalCount > 0 ? "Investigate" : "Clear"}
              </span>
            </div>
          </div>
          <div className="h-12 w-12 rounded-full border-4 border-[var(--tac-surface-container)] flex items-center justify-center">
            <Shield size={18} className="text-[var(--tac-error)]" />
          </div>
        </div>
      </div>

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-3 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <div className="flex-1 tac-card overflow-hidden flex flex-col min-h-[400px]">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[var(--tac-surface-container-low)] border-b border-[var(--tac-outline-variant)] sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">Device Name</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">OS</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">User</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">IP Address</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">Last Seen</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)] w-48">Risk</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">Status</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tac-outline-variant)]/50 tac-body-md">
              {loading && devices.length === 0 && (
                <tr><td colSpan={8} className="py-6 text-center text-[var(--tac-on-surface-variant)]">Loading fleet…</td></tr>
              )}
              {!loading && devices.length === 0 && (
                <tr><td colSpan={8} className="py-6 text-center text-[var(--tac-on-surface-variant)]">No devices match the current filters.</td></tr>
              )}
              {devices.map((d) => {
                const score = riskScore(d);
                const risk = riskClass(score);
                const pill = STATUS_PILL[d.status] ?? "tac-pill-offline";
                return (
                  <tr key={d.id} className="hover:bg-white/5 transition-colors group">
                    <td className="py-2.5 px-4 font-medium text-[var(--tac-on-surface)]">
                      <div className="flex items-center gap-2">
                        <Server size={14} className="text-[var(--tac-on-surface-variant)]" />
                        {d.hostname}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-[var(--tac-on-surface-variant)]">{osLabel(d.os)}</td>
                    <td className="py-2.5 px-4 text-[var(--tac-on-surface-variant)]">{d.username || "—"}</td>
                    <td className="py-2.5 px-4 tac-mono tac-body-sm text-[var(--tac-outline)]">{d.ipAddress || "—"}</td>
                    <td className="py-2.5 px-4 text-[var(--tac-outline)]">{relativeTime(d.lastSeen)}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className={`w-8 text-right font-medium ${risk.text}`}>{score}</span>
                        <div className="flex-1 h-1.5 bg-[var(--tac-surface-container-highest)] rounded-full overflow-hidden">
                          <div className={`h-full ${risk.bar}`} style={{ width: `${score}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`tac-pill ${pill}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {d.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          disabled={busy === d.id + ":isolate"}
                          onClick={() => sendCommand(d.id, "isolate")}
                          className="p-1 text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-error)] hover:bg-[var(--tac-error)]/10 rounded transition-colors disabled:opacity-50"
                          title="Isolate Host"
                        >
                          <Lock size={16} />
                        </button>
                        <button
                          disabled={busy === d.id + ":restart"}
                          onClick={() => sendCommand(d.id, "restart")}
                          className="p-1 text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-primary)] hover:bg-[var(--tac-primary)]/10 rounded transition-colors disabled:opacity-50"
                          title="Restart agent"
                        >
                          <RotateCcw size={16} />
                        </button>
                        <button
                          className="p-1 text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-on-surface)] hover:bg-[var(--tac-surface-container)] rounded transition-colors"
                          title="View details"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          disabled={busy === d.id + ":delete"}
                          onClick={() => deleteDevice(d.id)}
                          className="p-1 text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-error)] hover:bg-[var(--tac-error)]/10 rounded transition-colors disabled:opacity-50"
                          title="Remove device"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="p-3 border-t border-white/10 bg-[var(--tac-surface-container-low)] flex justify-between items-center tac-body-sm text-[var(--tac-on-surface-variant)]">
          <span>Showing {devices.length} of {total} devices</span>
          <span className="tac-mono">Auto-refresh · 15s</span>
        </div>
      </div>
    </>
  );
}
