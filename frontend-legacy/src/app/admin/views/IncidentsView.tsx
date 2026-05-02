"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Search,
  X,
  Shield,
  ShieldOff,
  Clipboard,
  Globe,
  Upload,
  Monitor,
  Check,
} from "lucide-react";
import {
  Panel,
  RiskBadge,
  TableRowSkeleton,
  EmptyState,
} from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { cn, relativeTime } from "@/lib/utils";
import type { Incident } from "@/lib/types";
import { toast } from "sonner";

const SOURCE_ICON: Record<Incident["source"], React.ReactNode> = {
  clipboard: <Clipboard className="w-3 h-3" />,
  network: <Globe className="w-3 h-3" />,
  upload: <Upload className="w-3 h-3" />,
  browser: <Monitor className="w-3 h-3" />,
};

export default function IncidentsView() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<"all" | "low" | "medium" | "high" | "critical">("all");
  const [sourceFilter, setSourceFilter] = useState<Incident["source"] | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "blocked" | "logged">("all");
  const [selected, setSelected] = useState<Incident | null>(null);

  const load = async () => {
    try {
      const d = await apiFetch<{ incidents: Incident[] }>("/api/v1/incidents?limit=200");
      setIncidents(d.incidents);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const filtered = useMemo(() => {
    return incidents.filter((i) => {
      if (riskFilter !== "all") {
        const risk = i.riskScore;
        if (riskFilter === "critical" && risk < 80) return false;
        if (riskFilter === "high" && (risk < 60 || risk >= 80)) return false;
        if (riskFilter === "medium" && (risk < 30 || risk >= 60)) return false;
        if (riskFilter === "low" && risk >= 30) return false;
      }
      if (sourceFilter !== "all" && i.source !== sourceFilter) return false;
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
    });
  }, [incidents, search, riskFilter, sourceFilter, statusFilter]);

  const markResolved = async (id: string) => {
    try {
      await apiFetch(`/api/v1/incidents/${id}`, {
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
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-4"
    >
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[280px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, host, destination…"
            className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <FilterGroup
          label="Risk"
          options={["all", "critical", "high", "medium", "low"]}
          value={riskFilter}
          onChange={(v) => setRiskFilter(v as typeof riskFilter)}
        />
        <FilterGroup
          label="Source"
          options={["all", "clipboard", "network", "upload", "browser"]}
          value={sourceFilter}
          onChange={(v) => setSourceFilter(v as typeof sourceFilter)}
        />
        <FilterGroup
          label="Status"
          options={["all", "blocked", "logged"]}
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as typeof statusFilter)}
        />
      </div>

      <Panel
        title="Incident Log"
        badge={`${filtered.length}`}
        icon={<AlertTriangle className="w-3.5 h-3.5" />}
      >
        {loading ? (
          <table className="w-full">
            <tbody>
              {Array.from({ length: 8 }).map((_, i) => (
                <TableRowSkeleton key={i} cols={7} />
              ))}
            </tbody>
          </table>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Shield className="w-6 h-6" />}
            title="No incidents match"
            description={
              search || riskFilter !== "all" || sourceFilter !== "all" || statusFilter !== "all"
                ? "Try adjusting your filters."
                : "All clear. Endpoints are healthy."
            }
          />
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-left min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200">
                  {["Time", "User", "Host", "Source", "Destination", "Risk", "Status", "Findings"].map((h) => (
                    <th
                      key={h}
                      className="pb-3 px-5 first:pl-5 last:pr-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((i) => (
                  <tr
                    key={i.id}
                    className="group hover:bg-slate-50 cursor-pointer"
                    onClick={() => setSelected(i)}
                  >
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {relativeTime(i.timestamp)}
                    </td>
                    <td className="py-3 px-5 text-[12px] font-semibold text-slate-700 whitespace-nowrap">
                      {i.username}
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {i.hostname}
                    </td>
                    <td className="py-3 px-5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {SOURCE_ICON[i.source]}
                        {i.source}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500 max-w-[220px] truncate">
                      {i.destination}
                    </td>
                    <td className="py-3 px-5">
                      <RiskBadge score={i.riskScore} />
                    </td>
                    <td className="py-3 px-5">
                      {i.blocked ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
                          <ShieldOff className="w-3 h-3" />
                          blocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                          <Shield className="w-3 h-3" />
                          logged
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500 max-w-[220px] truncate">
                      {i.findings.map((f) => `${f.type}×${f.count}`).join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {selected && (
        <IncidentDetailModal
          incident={selected}
          onClose={() => setSelected(null)}
          onResolve={(id) => {
            markResolved(id);
            setSelected(null);
          }}
        />
      )}
    </motion.div>
  );
}

function FilterGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={cn(
              "px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
              value === o ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-600",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function IncidentDetailModal({
  incident,
  onClose,
  onResolve,
}: {
  incident: Incident;
  onClose: () => void;
  onResolve: (id: string) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white">
          <div className="flex items-center gap-3">
            <div className="text-sm font-bold text-slate-800">Incident Detail</div>
            <RiskBadge score={incident.riskScore} />
            {incident.blocked ? (
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                Blocked
              </span>
            ) : (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                Logged
              </span>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <DetailRow label="User" value={incident.username} />
            <DetailRow label="Host" value={incident.hostname} mono />
            <DetailRow label="Source" value={incident.source} />
            <DetailRow label="Destination" value={incident.destination} mono />
            <DetailRow label="Type" value={incident.incidentType} />
            <DetailRow
              label="Time"
              value={new Date(incident.timestamp).toLocaleString()}
              mono
            />
          </div>

          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
              Findings
            </div>
            <div className="space-y-2">
              {incident.findings.map((f, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="text-xs font-bold text-slate-700">{f.type}</div>
                    <div className="text-[10px] font-mono text-slate-400">×{f.count}</div>
                    {f.example && (
                      <code className="text-[10px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        {f.example}
                      </code>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    +{f.riskContribution}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
              Content snippet
            </div>
            <pre className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 max-h-48 overflow-auto whitespace-pre-wrap break-all">
              {incident.contentSnippet}
            </pre>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-600 hover:border-slate-300"
            >
              Close
            </button>
            {!incident.resolved && (
              <button
                onClick={() => onResolve(incident.id)}
                className="flex-1 px-4 py-2.5 bg-slate-900 text-white rounded-lg text-[11px] font-bold hover:bg-slate-800 inline-flex items-center justify-center gap-2"
              >
                <Check className="w-3.5 h-3.5" />
                Mark resolved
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
      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
        {label}
      </div>
      <div
        className={cn(
          "text-[12px] text-slate-700",
          mono ? "font-mono break-all" : "font-semibold capitalize",
        )}
      >
        {value}
      </div>
    </div>
  );
}
