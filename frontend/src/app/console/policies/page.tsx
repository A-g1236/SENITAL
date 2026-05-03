"use client";

import { useEffect, useState } from "react";
import { FileLock2, Plus, Edit, Trash2, AlertTriangle, ChevronRight, Power } from "lucide-react";

import { sentinelFetch } from "../_lib/api";
import { PageHeader, PrimaryButton, GhostButton } from "../_components/PageHeader";

interface Policy {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  blockThreshold?: number;
  blockedDomains?: string[];
  enforcementLevel?: string;
  scope?: string;
  scopeValues?: string[];
}

export default function PoliciesPage() {
  const [items, setItems] = useState<Policy[]>([]);
  const [selected, setSelected] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await sentinelFetch<{ policies: Policy[] }>("/policies");
      const list = data.policies ?? [];
      setItems(list);
      if (!selected && list.length > 0) setSelected(list[0]);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load policies");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (p: Policy) => {
    try {
      await sentinelFetch(`/policies/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !p.enabled }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Update failed");
    }
  };

  const remove = async (p: Policy) => {
    if (!confirm(`Delete policy "${p.name}"?`)) return;
    try {
      await sentinelFetch(`/policies/${p.id}`, { method: "DELETE" });
      if (selected?.id === p.id) setSelected(null);
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Delete failed");
    }
  };

  return (
    <>
      <PageHeader
        title="Security Policies"
        badge={`${items.length} active`}
        description="Centralized policy library applied across the endpoint fleet."
        actions={<PrimaryButton><Plus size={16} /> New policy</PrimaryButton>}
      />

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-[500px]">
        {/* List */}
        <div className="lg:col-span-5 tac-card overflow-hidden flex flex-col">
          <div className="p-4 border-b border-white/10 bg-[var(--tac-surface-container-low)] flex items-center gap-2">
            <FileLock2 size={18} className="text-[var(--tac-primary)]" />
            <h3 className="tac-h3">Policy library</h3>
          </div>
          <ul className="flex-1 overflow-auto divide-y divide-white/5">
            {loading && items.length === 0 && (
              <li className="p-4 text-center text-[var(--tac-on-surface-variant)] tac-body-sm">Loading…</li>
            )}
            {!loading && items.length === 0 && (
              <li className="p-4 text-center text-[var(--tac-on-surface-variant)] tac-body-sm">No policies configured.</li>
            )}
            {items.map((p) => {
              const active = selected?.id === p.id;
              return (
                <li
                  key={p.id}
                  onClick={() => setSelected(p)}
                  className={`px-4 py-3 cursor-pointer transition-colors ${active ? "bg-white/5" : "hover:bg-white/5"}`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-2 h-2 rounded-full ${p.enabled ? "bg-emerald-400" : "bg-[var(--tac-outline)]"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[var(--tac-on-surface)] truncate">{p.name}</div>
                      <div className="tac-body-sm text-[var(--tac-on-surface-variant)] truncate">{p.description ?? "—"}</div>
                    </div>
                    <span className="tac-mono tac-body-sm text-[var(--tac-on-surface-variant)] mr-2">
                      {p.enforcementLevel ?? "—"}
                    </span>
                    <ChevronRight size={14} className="text-[var(--tac-outline)]" />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Detail */}
        <div className="lg:col-span-7 tac-card overflow-hidden flex flex-col">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-[var(--tac-on-surface-variant)]">
              <FileLock2 size={48} className="text-[var(--tac-outline)]" />
              <p className="tac-body-md">Select a policy to inspect.</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-6 border-b border-white/10 bg-[var(--tac-surface-container-low)] flex justify-between items-start gap-4">
                <div>
                  <h3 className="tac-h2">{selected.name}</h3>
                  <p className="tac-body-md text-[var(--tac-on-surface-variant)] mt-1">{selected.description ?? "No description."}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => toggle(selected)} className="px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] text-sm flex items-center gap-2 hover:bg-white/5">
                    <Power size={14} /> {selected.enabled ? "Disable" : "Enable"}
                  </button>
                  <button className="px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] text-sm flex items-center gap-2 hover:bg-white/5">
                    <Edit size={14} /> Edit
                  </button>
                  <button onClick={() => remove(selected)} className="px-3 py-1.5 rounded border border-[var(--tac-error)]/50 text-[var(--tac-error)] text-sm flex items-center gap-2 hover:bg-[var(--tac-error)]/10">
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>

              <div className="p-6 grid grid-cols-2 gap-4 overflow-auto">
                <Field label="Status" value={selected.enabled ? "Enabled" : "Disabled"} tone={selected.enabled ? "good" : "neutral"} />
                <Field label="Enforcement" value={selected.enforcementLevel ?? "—"} />
                <Field label="Block threshold" value={selected.blockThreshold != null ? String(selected.blockThreshold) : "—"} mono />
                <Field label="Scope" value={`${selected.scope ?? "—"}${selected.scopeValues?.length ? ` (${selected.scopeValues.join(", ")})` : ""}`} />

                <div className="col-span-2">
                  <span className="tac-label-caps text-[var(--tac-on-surface-variant)]">Blocked domains</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(selected.blockedDomains ?? []).length === 0 && (
                      <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">No domain rules attached.</span>
                    )}
                    {(selected.blockedDomains ?? []).map((d) => (
                      <span key={d} className="tac-mono text-xs px-2 py-1 rounded bg-[var(--tac-surface-container-low)] border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface)]">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Field({ label, value, mono, tone }: { label: string; value: string; mono?: boolean; tone?: "good" | "bad" | "neutral" }) {
  const toneCls = tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-[var(--tac-error)]" : "";
  return (
    <div>
      <span className="tac-label-caps text-[var(--tac-on-surface-variant)]">{label}</span>
      <div className={`mt-1 ${mono ? "tac-mono" : ""} ${toneCls} text-[var(--tac-on-surface)] tac-body-md`}>{value}</div>
    </div>
  );
}
