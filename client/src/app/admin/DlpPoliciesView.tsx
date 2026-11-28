"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Plus, Power, PowerOff, Trash2, X, PlusCircle, HelpCircle } from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, Skeleton } from "./components";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/shared-types";

export interface DlpPolicy {
  id: string;
  pattern: string;
  label: string;
  enabled: boolean;
  createdAt: string;
}

export default function DlpPoliciesView() {
  const [policies, setPolicies] = useState<DlpPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  
  const [newPattern, setNewPattern] = useState("");
  const [newLabel, setNewLabel] = useState("INTERNAL_CODENAME");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    try {
      const d = await apiFetch<{ policies: DlpPolicy[] }>("/api/v1/dlp/policies");
      setPolicies(d.policies);
    } catch (e) {
      if (loading) toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async (p: DlpPolicy) => {
    try {
      const d = await apiFetch<{ policy: DlpPolicy }>(`/api/v1/dlp/policies?id=${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !p.enabled }),
      });
      setPolicies((arr) => arr.map((x) => (x.id === p.id ? d.policy : x)));
      toast.success(d.policy.enabled ? "Policy enabled" : "Policy disabled");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/v1/dlp/policies?id=${id}`, { method: "DELETE" });
      setPolicies((arr) => arr.filter((x) => x.id !== id));
      toast.success("Policy removed");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPattern.trim()) {
      toast.error("Secret pattern/phrase is required.");
      return;
    }
    setSubmitting(true);
    try {
      const d = await apiFetch<{ policy: DlpPolicy }>("/api/v1/dlp/policies", {
        method: "POST",
        body: JSON.stringify({
          pattern: newPattern.trim(),
          label: newLabel.trim(),
        }),
      });
      setPolicies((prev) => [d.policy, ...prev]);
      setCreating(false);
      setNewPattern("");
      setNewLabel("INTERNAL_CODENAME");
      toast.success("Custom AI-DLP policy registered");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const PRESETS = [
    { label: "INTERNAL_CODENAME", desc: "For secret internal codenames (e.g. Project Phoenix)" },
    { label: "PROPRIETARY_TECH", desc: "For proprietary algorithms or technologies" },
    { label: "SECRET_PLATFORM", desc: "For classified servers or platforms" },
    { label: "CLIENT_ID", desc: "For sensitive enterprise client IDs" },
    { label: "FINANCIAL_CODE", desc: "For private transaction or ledger codes" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-4 font-sans"
    >
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
          {loading ? "Loading…" : `${policies.length} custom policies · ${policies.filter((p) => p.enabled).length} active`}
        </div>
        <button
          onClick={() => setCreating(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/20 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" /> New Custom Policy
        </button>
      </div>

      <Panel title="AI-DLP Custom Policies" badge={`${policies.length}`} icon={<ShieldCheck className="w-3.5 h-3.5 text-blue-500" />}>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-4 -mt-2">
          Define company-specific phrases, secret keywords, or codenames that must be dynamically redacted with descriptive placeholders when employees interact with external LLMs.
        </p>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : policies.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6 text-slate-400" />}
            title="No custom policies"
            description="Create a policy to define what specific phrases or keywords should be automatically redacted by the AI gateway."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Secret Pattern / Phrase</th>
                  <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Replacement Label</th>
                  <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Created</th>
                  <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status</th>
                  <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                {policies.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/30 group transition-colors">
                    <td className="py-3.5 pr-3 text-[12px] font-semibold text-slate-700 dark:text-slate-200 font-mono">
                      {p.pattern}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-900/40 font-mono">
                        REDACTED_{p.label}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 text-[11px] text-slate-500 tabular-nums">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                        <span className={cn("w-1.5 h-1.5 rounded-full", p.enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700")} />
                        {p.enabled ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toggle(p)}
                          className={cn(
                            "w-12 h-6 rounded-full p-0.5 flex items-center transition-all cursor-pointer",
                            p.enabled ? "bg-emerald-500/20 border border-emerald-500/30" : "bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                          )}
                        >
                          <div
                            className={cn(
                              "w-5 h-5 rounded-full transition-all flex items-center justify-center",
                              p.enabled ? "bg-emerald-500 translate-x-6" : "bg-slate-400 dark:bg-slate-500 translate-x-0"
                            )}
                          >
                            {p.enabled ? <Power className="w-3 h-3 text-white" /> : <PowerOff className="w-3 h-3 text-white" />}
                          </div>
                        </button>
                        <button
                          onClick={() => remove(p.id)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-rose-500 transition-opacity cursor-pointer rounded-md hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Editor Modal */}
      <AnimatePresence>
        {creating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setCreating(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full shadow-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-500" /> Create Custom DLP Policy
                </h3>
                <button
                  onClick={() => setCreating(false)}
                  className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1.5">
                    Secret Pattern / Phrase *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPattern}
                    onChange={(e) => setNewPattern(e.target.value)}
                    placeholder="e.g. Project Phoenix"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                  />
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                    Any occurrences of this phrase in LLM requests will be masked.
                  </span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1.5">
                    Classification Label
                  </label>
                  <div className="relative">
                    <select
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500 cursor-pointer appearance-none"
                    >
                      {PRESETS.map((p) => (
                        <option key={p.label} value={p.label}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-850 rounded-lg p-3 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <HelpCircle className="w-3 h-3 text-slate-400" /> Selected Presets Info
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {PRESETS.find((p) => p.label === newLabel)?.desc}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono pt-1">
                    Mask Output: <span className="font-bold text-blue-500 dark:text-blue-400">[REDACTED_{newLabel}_1]</span>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
                  >
                    {submitting ? "Saving..." : "Add Policy"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
