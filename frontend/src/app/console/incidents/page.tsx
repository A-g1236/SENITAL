"use client";

import { useEffect, useState, useMemo } from "react";
import {
  AlertTriangle, CheckCheck, Filter, Search, Shield, ShieldAlert, Siren, ChevronRight, Download,
} from "lucide-react";

import { sentinelFetch } from "../_lib/api";
import { relativeTime } from "../_lib/format";
import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";

interface Incident {
  id: string;
  username: string;
  hostname: string;
  source?: string;
  destination?: string;
  incident_type?: string;
  incidentType?: string;
  risk_score?: number;
  riskScore?: number;
  blocked: boolean;
  timestamp?: string;
  content_snippet?: string;
  contentSnippet?: string;
}

function severity(score: number): { label: string; pill: string; bar: string } {
  if (score >= 80) return { label: "Critical", pill: "tac-pill-error", bar: "bg-[var(--tac-error)]" };
  if (score >= 60) return { label: "High", pill: "tac-pill-stale", bar: "bg-[var(--tac-tertiary)]" };
  if (score >= 40) return { label: "Medium", pill: "tac-pill-online", bar: "bg-[var(--tac-primary)]" };
  return { label: "Low", pill: "tac-pill-offline", bar: "bg-[var(--tac-on-surface-variant)]" };
}

const CATEGORIES = ["malware", "network", "data_exfiltration", "policy_violation", "phishing"];

export default function IncidentsPage() {
  const [items, setItems] = useState<Incident[]>([]);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [enabledSeverities, setEnabledSeverities] = useState<Record<string, boolean>>({
    Critical: true, High: true, Medium: true, Low: false,
  });
  const [enabledCategories, setEnabledCategories] = useState<Record<string, boolean>>(
    Object.fromEntries(CATEGORIES.map((c) => [c, true])),
  );

  const load = async () => {
    try {
      const data = await sentinelFetch<{ incidents: Incident[] }>("/incidents?limit=200");
      setItems(data.incidents ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    return items.filter((i) => {
      const score = i.risk_score ?? i.riskScore ?? 0;
      const sev = severity(score).label;
      if (!enabledSeverities[sev]) return false;
      const cat = (i.incident_type ?? i.incidentType ?? "").toLowerCase();
      if (cat && !enabledCategories[cat] && CATEGORIES.includes(cat)) return false;
      if (search) {
        const q = search.toLowerCase();
        const blob = `${i.username} ${i.hostname} ${cat} ${i.source ?? ""} ${i.destination ?? ""}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [items, enabledSeverities, enabledCategories, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const i of items) c[severity(i.risk_score ?? i.riskScore ?? 0).label]++;
    return c;
  }, [items]);

  const acknowledge = async (id: string) => {
    try {
      await sentinelFetch(`/incidents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "acknowledged" }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Acknowledge failed");
    }
  };

  return (
    <>
      <PageHeader
        title="Incident Response"
        badge={`${items.length} in scope`}
        description="Live triage queue across the endpoint fleet."
        actions={
          <>
            <GhostButton><Download size={16} /> Export</GhostButton>
            <PrimaryButton onClick={load}><CheckCheck size={16} /> Mark all reviewed</PrimaryButton>
          </>
        }
      />

      <div className="flex-1 flex gap-4 min-h-[600px]">
        {/* Left: filters */}
        <aside className="w-64 shrink-0 flex flex-col gap-4">
          <div className="tac-card-low p-4 flex flex-col gap-2">
            <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)] mb-1">Quick actions</h3>
            <button className="w-full bg-[var(--tac-surface-container-highest)] hover:bg-[var(--tac-surface-bright)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] py-2 px-3 rounded flex items-center justify-center gap-2 tac-body-sm">
              <CheckCheck size={14} /> Acknowledge all
            </button>
            <button className="w-full bg-[var(--tac-surface-container-highest)] hover:bg-[var(--tac-surface-bright)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] py-2 px-3 rounded flex items-center justify-center gap-2 tac-body-sm">
              <Siren size={14} /> Escalate
            </button>
          </div>

          <div className="tac-card-low p-4 flex flex-col gap-3 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)]">Filters</h3>
              <button
                onClick={() => {
                  setSearch("");
                  setEnabledSeverities({ Critical: true, High: true, Medium: true, Low: false });
                  setEnabledCategories(Object.fromEntries(CATEGORIES.map((c) => [c, true])));
                }}
                className="text-[var(--tac-primary)] hover:underline tac-body-sm"
              >
                Reset
              </button>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tac-outline)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                type="text"
                placeholder="Search…"
                className="w-full bg-[var(--tac-surface-container)] text-[var(--tac-on-surface)] border border-[var(--tac-outline-variant)] rounded text-sm py-1.5 pl-9 pr-3 outline-none"
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">Severity</span>
              {(["Critical", "High", "Medium", "Low"] as const).map((s) => {
                const tone = s === "Critical" ? "bg-[var(--tac-error)]/10 text-[var(--tac-error)]"
                  : s === "High" ? "bg-[var(--tac-tertiary)]/10 text-[var(--tac-tertiary)]"
                  : s === "Medium" ? "bg-[var(--tac-primary)]/10 text-[var(--tac-primary)]"
                  : "bg-white/5 text-[var(--tac-on-surface-variant)]";
                return (
                  <label key={s} className="flex items-center gap-2 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={enabledSeverities[s] ?? false}
                      onChange={(e) => setEnabledSeverities((p) => ({ ...p, [s]: e.target.checked }))}
                      className="rounded-sm border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container)] text-[var(--tac-primary)]"
                    />
                    <span className="tac-body-sm group-hover:text-white">{s}</span>
                    <span className={`ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold ${tone}`}>{counts[s] ?? 0}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col gap-2">
              <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">Category</span>
              {CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={enabledCategories[c] ?? true}
                    onChange={(e) => setEnabledCategories((p) => ({ ...p, [c]: e.target.checked }))}
                    className="rounded-sm border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container)] text-[var(--tac-primary)]"
                  />
                  <span className="tac-body-sm group-hover:text-white">{c.replace(/_/g, " ")}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* Center: incident table */}
        <div className="flex-1 tac-card overflow-hidden flex flex-col">
          <div className="p-4 border-b border-white/10 bg-[var(--tac-surface-container-low)] flex items-center gap-3">
            <ShieldAlert size={18} className="text-[var(--tac-error)]" />
            <h3 className="tac-h3">{filtered.length} incidents</h3>
            <span className="ml-auto tac-body-sm text-[var(--tac-on-surface-variant)] tac-mono">Auto · 15s</span>
          </div>

          {error && (
            <div className="m-3 p-3 border border-[var(--tac-error)]/40 bg-[var(--tac-error)]/10 rounded tac-body-sm text-[var(--tac-error)]">{error}</div>
          )}

          <div className="flex-1 overflow-auto">
            {loading && filtered.length === 0 && (
              <div className="p-6 text-center text-[var(--tac-on-surface-variant)]">Loading triage queue…</div>
            )}
            {!loading && filtered.length === 0 && (
              <div className="p-6 text-center text-[var(--tac-on-surface-variant)]">No incidents match the current filters.</div>
            )}

            <ul className="divide-y divide-white/5">
              {filtered.map((i) => {
                const score = i.risk_score ?? i.riskScore ?? 0;
                const sev = severity(score);
                const isSelected = selected?.id === i.id;
                return (
                  <li
                    key={i.id}
                    onClick={() => setSelected(i)}
                    className={`px-4 py-3 cursor-pointer transition-colors ${isSelected ? "bg-white/5" : "hover:bg-white/5"}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`tac-pill ${sev.pill}`}>{sev.label}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[var(--tac-on-surface)] truncate">
                            {i.incident_type ?? i.incidentType ?? "Unknown"}
                          </span>
                          {i.blocked && (
                            <span className="tac-label-caps text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded">blocked</span>
                          )}
                        </div>
                        <div className="tac-body-sm text-[var(--tac-on-surface-variant)] truncate">
                          {i.username} · <span className="tac-mono">{i.hostname}</span> → {i.destination ?? "—"}
                        </div>
                      </div>
                      <span className="tac-mono tac-body-sm text-[var(--tac-on-surface-variant)] mr-2">{score}</span>
                      <span className="tac-body-sm text-[var(--tac-outline)]">{relativeTime(i.timestamp)}</span>
                      <ChevronRight size={14} className="text-[var(--tac-outline)]" />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Right: detail */}
        <aside className="w-96 shrink-0 tac-card-low p-4 flex flex-col gap-3 overflow-auto">
          {!selected ? (
            <div className="flex flex-col items-center justify-center text-center gap-2 h-full text-[var(--tac-on-surface-variant)]">
              <Shield size={36} className="text-[var(--tac-outline)]" />
              <p className="tac-body-md">Select an incident to inspect.</p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="tac-h3">{selected.incident_type ?? selected.incidentType ?? "Incident"}</h3>
                  <p className="tac-body-sm text-[var(--tac-on-surface-variant)]">{relativeTime(selected.timestamp)} · #{selected.id.slice(0, 8)}</p>
                </div>
                <span className={`tac-pill ${severity(selected.risk_score ?? selected.riskScore ?? 0).pill}`}>
                  {severity(selected.risk_score ?? selected.riskScore ?? 0).label}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-2 tac-body-sm mt-2">
                <dt className="text-[var(--tac-on-surface-variant)]">User</dt>
                <dd className="text-[var(--tac-on-surface)]">{selected.username || "—"}</dd>
                <dt className="text-[var(--tac-on-surface-variant)]">Device</dt>
                <dd className="tac-mono">{selected.hostname || "—"}</dd>
                <dt className="text-[var(--tac-on-surface-variant)]">Source</dt>
                <dd className="tac-mono">{selected.source || "—"}</dd>
                <dt className="text-[var(--tac-on-surface-variant)]">Destination</dt>
                <dd className="tac-mono">{selected.destination || "—"}</dd>
                <dt className="text-[var(--tac-on-surface-variant)]">Risk score</dt>
                <dd className="tac-mono">{selected.risk_score ?? selected.riskScore ?? 0}</dd>
                <dt className="text-[var(--tac-on-surface-variant)]">Blocked</dt>
                <dd>{selected.blocked ? "Yes" : "No"}</dd>
              </dl>

              {(selected.contentSnippet ?? selected.content_snippet) && (
                <div>
                  <h4 className="tac-label-caps text-[var(--tac-on-surface-variant)] mb-1">Snippet</h4>
                  <pre className="bg-[var(--tac-surface-container-lowest)] tac-mono text-[12px] p-3 rounded border border-[var(--tac-outline-variant)] whitespace-pre-wrap break-words text-[var(--tac-on-surface-variant)] max-h-48 overflow-auto">
                    {selected.contentSnippet ?? selected.content_snippet}
                  </pre>
                </div>
              )}

              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => acknowledge(selected.id)}
                  className="flex-1 bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold py-2 rounded hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors flex items-center justify-center gap-2"
                >
                  <CheckCheck size={14} /> Acknowledge
                </button>
                <button className="flex-1 bg-[var(--tac-surface-container-highest)] text-[var(--tac-on-surface)] text-sm font-medium py-2 rounded border border-[var(--tac-outline-variant)] hover:border-[var(--tac-outline)] transition-colors flex items-center justify-center gap-2">
                  <Siren size={14} /> Escalate
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
