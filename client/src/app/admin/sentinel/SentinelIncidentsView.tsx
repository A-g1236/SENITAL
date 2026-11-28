"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle, Search, X, ShieldOff, Shield, Check,
  Clipboard as ClipboardIcon, Globe, Upload, Monitor as MonitorIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, RiskBadge, TableRowSkeleton } from "../components";
import { cn } from "@/lib/utils";
import { sentinelFetch } from "./api";
import type { SentinelIncident } from "./types";

const SOURCE_ICON: Record<string, React.ReactNode> = {
  clipboard: <ClipboardIcon className="w-3 h-3" />,
  network: <Globe className="w-3 h-3" />,
  upload: <Upload className="w-3 h-3" />,
  browser: <MonitorIcon className="w-3 h-3" />,
};

function relativeTime(iso: string) {
  const d = new Date(iso).getTime();
  const sec = Math.floor((Date.now() - d) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function riskLevel(score: number): "critical" | "high" | "medium" | "low" {
  if (score >= 80) return "critical";
  if (score >= 60) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export default function SentinelIncidentsView() {
  const [incidents, setIncidents] = useState<SentinelIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<"all" | "critical" | "high" | "medium" | "low">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "blocked" | "logged">("all");
  const [selected, setSelected] = useState<SentinelIncident | null>(null);

  const load = async () => {
    try {
      const d = await sentinelFetch<{ incidents: SentinelIncident[] }>("/incidents?limit=200");
      setIncidents(d.incidents);
    } catch (e) {
      // First-load failures shouldn't spam toasts on every poll
      if (loading) toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void load();
    });
    const t = setInterval(load, 5000);
    return () => {
      cancelAnimationFrame(id);
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => incidents.filter((i) => {
    if (riskFilter !== "all" && riskLevel(i.riskScore) !== riskFilter) return false;
    if (statusFilter === "blocked" && !i.blocked) return false;
    if (statusFilter === "logged" && i.blocked) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        i.username.toLowerCase().includes(q) ||
        i.hostname.toLowerCase().includes(q) ||
        i.destination.toLowerCase().includes(q) ||
        i.contentSnippet.toLowerCase().includes(q)
      );
    }
    return true;
  }), [incidents, search, riskFilter, statusFilter]);

  const markResolved = async (id: string) => {
    try {
      await sentinelFetch(`/incidents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ resolved: true }),
      });
      setIncidents((p) => p.map((i) => (i.id === id ? { ...i, resolved: true } : i)));
      toast.success("Incident marked resolved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, host, destination…"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-9 py-2 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"
          />
        </div>
        <FilterGroup label="Risk" value={riskFilter} options={["all", "critical", "high", "medium", "low"]} onChange={(v) => setRiskFilter(v as typeof riskFilter)} />
        <FilterGroup label="Status" value={statusFilter} options={["all", "blocked", "logged"]} onChange={(v) => setStatusFilter(v as typeof statusFilter)} />
      </div>

      <Panel title="Endpoint Incidents" badge={`${filtered.length}`} icon={<AlertTriangle className="w-3.5 h-3.5" />}>
        {loading ? (
          <table className="w-full"><tbody>{Array.from({ length: 6 }).map((_, i) => <TableRowSkeleton key={i} />)}</tbody></table>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Shield className="w-6 h-6" />} title="No endpoint incidents" description="Sentinel agents are scanning endpoint clipboards and traffic. Detected events appear here." />
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200">
                {["Time", "User", "Host", "Source", "Destination", "Risk", "Status"].map((h) => (
                  <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 50).map((i) => (
                <tr key={i.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelected(i)}>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500 tabular-nums">{relativeTime(i.timestamp)}</td>
                  <td className="py-3 pr-4 text-[11px] font-semibold text-slate-700">{i.username}</td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500">{i.hostname}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      {SOURCE_ICON[i.source]}
                      {i.source}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500 max-w-[180px] truncate">{i.destination}</td>
                  <td className="py-3 pr-4"><RiskBadge level={riskLevel(i.riskScore)} /></td>
                  <td className="py-3">
                    <span className={cn(
                      "inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider",
                      i.blocked ? "text-rose-500" : "text-amber-500",
                    )}>
                      {i.blocked ? <ShieldOff className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                      {i.blocked ? "blocked" : "logged"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <AnimatePresence>
        {selected && (
          <DetailModal
            incident={selected}
            onClose={() => setSelected(null)}
            onResolve={(id) => { markResolved(id); setSelected(null); }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function FilterGroup({ label, value, options, onChange }: {
  label: string; value: string; options: string[]; onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
      <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={cn(
              "px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
              value === o ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-500",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function DetailModal({ incident, onClose, onResolve }: {
  incident: SentinelIncident; onClose: () => void; onResolve: (id: string) => void;
}) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-slate-50 border border-slate-200 rounded-xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="text-sm font-bold text-slate-800">Incident Detail</div>
            <RiskBadge level={riskLevel(incident.riskScore)} />
            <span className={cn("text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border",
              incident.blocked ? "bg-rose-50 text-rose-600 border-rose-200" : "bg-amber-50 text-amber-600 border-amber-200")}>
              {incident.blocked ? "Blocked" : "Logged"}
            </span>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4 text-[12px]">
            <DetailRow label="User" value={incident.username} />
            <DetailRow label="Host" value={incident.hostname} mono />
            <DetailRow label="Source" value={incident.source} />
            <DetailRow label="Destination" value={incident.destination} mono />
            <DetailRow label="Type" value={incident.incidentType} />
            <DetailRow label="Time" value={new Date(incident.timestamp).toLocaleString()} mono />
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Findings</div>
            <div className="space-y-2">
              {incident.findings.map((f, i) => (
                <div key={i} className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{f.label || f.type}</span>
                    <span className="text-[10px] font-mono text-slate-400">×{f.count}</span>
                    {f.example && (
                      <code className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-805 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-800">{f.example}</code>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">+{f.riskContribution}</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Content snippet</div>
            <pre className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 max-h-48 overflow-auto whitespace-pre-wrap break-all">{incident.contentSnippet}</pre>
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-750">Close</button>
            {!incident.resolved && (
              <button onClick={() => onResolve(incident.id)}
                className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-500 inline-flex items-center justify-center gap-2">
                <Check className="w-3.5 h-3.5" />Mark resolved
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{label}</div>
      <div className={cn("text-slate-700", mono ? "font-mono break-all" : "font-semibold capitalize")}>{value}</div>
    </div>
  );
}
