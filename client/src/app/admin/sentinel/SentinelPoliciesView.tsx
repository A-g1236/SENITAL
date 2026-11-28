"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ScrollText, Plus, Power, PowerOff, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, Skeleton } from "../components";
import { cn } from "@/lib/utils";
import { sentinelFetch } from "./api";
import type { SentinelPolicy } from "./types";

export default function SentinelPoliciesView() {
  const [policies, setPolicies] = useState<SentinelPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SentinelPolicy | null>(null);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    try {
      const d = await sentinelFetch<{ policies: SentinelPolicy[] }>("/policies");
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

  const toggle = async (p: SentinelPolicy) => {
    try {
      const d = await sentinelFetch<{ policy: SentinelPolicy }>(`/policies/${p.id}`, {
        method: "PATCH", body: JSON.stringify({ enabled: !p.enabled }),
      });
      setPolicies((arr) => arr.map((x) => (x.id === p.id ? d.policy : x)));
      toast.success(d.policy.enabled ? "Policy enabled" : "Policy disabled");
    } catch (e) { toast.error((e as Error).message); }
  };

  const remove = async (id: string) => {
    try {
      await sentinelFetch(`/policies/${id}`, { method: "DELETE" });
      setPolicies((arr) => arr.filter((x) => x.id !== id));
      toast.success("Policy deleted");
    } catch (e) { toast.error((e as Error).message); }
  };

  const upsert = async (data: Partial<SentinelPolicy>, id?: string) => {
    try {
      const d = await sentinelFetch<{ policy: SentinelPolicy }>(
        id ? `/policies/${id}` : "/policies",
        { method: id ? "PATCH" : "POST", body: JSON.stringify(data) },
      );
      setPolicies((arr) => id ? arr.map((x) => (x.id === id ? d.policy : x)) : [d.policy, ...arr]);
      setEditing(null);
      setCreating(false);
      toast.success(id ? "Policy updated" : "Policy created");
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
          {loading ? "Loading…" : `${policies.length} policies · ${policies.filter((p) => p.enabled).length} enabled`}
        </div>
        <button onClick={() => setCreating(true)}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500/20">
          <Plus className="w-3.5 h-3.5" />New Policy
        </button>
      </div>

      <Panel title="Detection Policies" badge={`${policies.length}`} icon={<ScrollText className="w-3.5 h-3.5" />}>
        {loading ? (
          <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : policies.length === 0 ? (
          <EmptyState icon={<ScrollText className="w-6 h-6" />} title="No policies yet" description="Create a policy to define what data should be blocked or warned on." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {policies.map((p) => <PolicyCard key={p.id} policy={p} onToggle={() => toggle(p)} onEdit={() => setEditing(p)} onDelete={() => remove(p.id)} />)}
          </div>
        )}
      </Panel>

      {(creating || editing) && (
        <PolicyEditor policy={editing} onClose={() => { setEditing(null); setCreating(false); }} onSave={(data) => upsert(data, editing?.id)} />
      )}
    </motion.div>
  );
}

function PolicyCard({ policy, onToggle, onEdit, onDelete }: {
  policy: SentinelPolicy; onToggle: () => void; onEdit: () => void; onDelete: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 group">
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button onClick={onEdit} className="text-sm font-bold text-slate-800 hover:underline text-left">{policy.name}</button>
            <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider border",
              policy.enforcementLevel === "block" ? "bg-rose-50 text-rose-600 border-rose-200"
                : policy.enforcementLevel === "warn" ? "bg-amber-50 text-amber-600 border-amber-200"
                  : "bg-slate-50 text-slate-500 border-slate-200")}>
              {policy.enforcementLevel}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 line-clamp-2">{policy.description}</div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={onToggle}
            className={cn("w-12 h-6 rounded-full p-0.5 flex items-center transition-all",
              policy.enabled ? "bg-emerald-500/20 border border-emerald-500/30" : "bg-slate-200 border border-slate-300")}>
            <div className={cn("w-5 h-5 rounded-full transition-all flex items-center justify-center",
              policy.enabled ? "bg-emerald-500 translate-x-6" : "bg-slate-400 translate-x-0")}>
              {policy.enabled ? <Power className="w-3 h-3 text-white" /> : <PowerOff className="w-3 h-3 text-white" />}
            </div>
          </button>
          <button onClick={onDelete} className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-rose-400">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 text-[10px]">
        <Field label="Threshold" value={`≥ ${policy.blockThreshold}`} />
        <Field label="Domains" value={`${policy.blockedDomains.length}`} />
        <Field label="Scope" value={policy.scope} />
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-slate-400 uppercase tracking-widest font-bold mb-1">{label}</div>
      <div className="text-slate-700 font-semibold tabular-nums capitalize">{value}</div>
    </div>
  );
}

function PolicyEditor({ policy, onClose, onSave }: {
  policy: SentinelPolicy | null; onClose: () => void; onSave: (data: Partial<SentinelPolicy>) => void;
}) {
  const [name, setName] = useState(policy?.name ?? "");
  const [description, setDescription] = useState(policy?.description ?? "");
  const [threshold, setThreshold] = useState(policy?.blockThreshold ?? 60);
  const [domains, setDomains] = useState((policy?.blockedDomains ?? []).join("\n"));
  const [enforcement, setEnforcement] = useState(policy?.enforcementLevel ?? "warn");
  const [scope, setScope] = useState(policy?.scope ?? "all");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Name required");
    onSave({
      name: name.trim(),
      description: description.trim(),
      blockThreshold: threshold,
      blockedDomains: domains.split("\n").map((d) => d.trim()).filter(Boolean),
      enforcementLevel: enforcement,
      scope,
      enabled: policy?.enabled ?? true,
    });
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-slate-50 border border-slate-200 rounded-xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="text-sm font-bold text-slate-800">{policy ? "Edit policy" : "New policy"}</div>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <Labeled label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Block PII to public AI"
              className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300" />
          </Labeled>
          <Labeled label="Description">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
              className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300" />
          </Labeled>
          <div className="grid grid-cols-2 gap-4">
            <Labeled label={`Risk threshold: ${threshold}`}>
              <input type="range" min={0} max={100} value={threshold} onChange={(e) => setThreshold(parseInt(e.target.value))} className="w-full" />
            </Labeled>
            <Labeled label="Enforcement">
              <select value={enforcement} onChange={(e) => setEnforcement(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300">
                <option value="monitor">Monitor</option>
                <option value="warn">Warn</option>
                <option value="block">Block</option>
              </select>
            </Labeled>
          </div>
          <Labeled label="Scope">
            <select value={scope} onChange={(e) => setScope(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300">
              <option value="all">All users</option>
              <option value="department">Specific departments</option>
              <option value="user">Specific users</option>
            </select>
          </Labeled>
          <Labeled label="Blocked domains (one per line)">
            <textarea value={domains} onChange={(e) => setDomains(e.target.value)} rows={4}
              placeholder="chat.openai.com&#10;claude.ai"
              className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 font-mono outline-none focus:border-slate-300" />
          </Labeled>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:border-slate-300">Cancel</button>
            <button type="submit"
              className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-500">
              {policy ? "Save changes" : "Create policy"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">{label}</div>
      {children}
    </label>
  );
}
