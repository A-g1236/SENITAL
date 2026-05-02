"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ScrollText, Plus, X, Power, PowerOff, Trash2 } from "lucide-react";
import { Panel, EmptyState, Skeleton } from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Policy } from "@/lib/types";
import { toast } from "sonner";

export default function PoliciesView() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Policy | null>(null);

  const load = async () => {
    try {
      const d = await apiFetch<{ policies: Policy[] }>("/api/v1/policies");
      setPolicies(d.policies);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleEnabled = async (p: Policy) => {
    try {
      const d = await apiFetch<{ policy: Policy }>(`/api/v1/policies/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !p.enabled }),
      });
      setPolicies((arr) => arr.map((x) => (x.id === p.id ? d.policy : x)));
      toast.success(d.policy.enabled ? "Policy enabled" : "Policy disabled");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const deletePolicy = async (id: string) => {
    try {
      await apiFetch(`/api/v1/policies/${id}`, { method: "DELETE" });
      setPolicies((arr) => arr.filter((x) => x.id !== id));
      toast.success("Policy deleted");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const upsert = async (data: Partial<Policy>, id?: string) => {
    try {
      const url = id ? `/api/v1/policies/${id}` : "/api/v1/policies";
      const d = await apiFetch<{ policy: Policy }>(url, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(data),
      });
      setPolicies((arr) => {
        if (id) return arr.map((x) => (x.id === id ? d.policy : x));
        return [d.policy, ...arr];
      });
      setShowCreate(false);
      setEditing(null);
      toast.success(id ? "Policy updated" : "Policy created");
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
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
          {loading ? "Loading…" : `${policies.length} policies · ${policies.filter((p) => p.enabled).length} active`}
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-slate-800"
        >
          <Plus className="w-3.5 h-3.5" />
          New Policy
        </button>
      </div>

      <Panel title="Policy Catalog" badge={`${policies.length}`} icon={<ScrollText className="w-3.5 h-3.5" />}>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : policies.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="w-6 h-6" />}
            title="No policies yet"
            description="Create a policy to define what data should be blocked or warned on."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {policies.map((p) => (
              <PolicyCard
                key={p.id}
                policy={p}
                onToggle={() => toggleEnabled(p)}
                onEdit={() => setEditing(p)}
                onDelete={() => deletePolicy(p.id)}
              />
            ))}
          </div>
        )}
      </Panel>

      {(showCreate || editing) && (
        <PolicyEditor
          policy={editing}
          onClose={() => {
            setShowCreate(false);
            setEditing(null);
          }}
          onSave={(data) => upsert(data, editing?.id)}
        />
      )}
    </motion.div>
  );
}

function PolicyCard({
  policy,
  onToggle,
  onEdit,
  onDelete,
}: {
  policy: Policy;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 group hover:border-slate-300 transition-all">
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button onClick={onEdit} className="text-sm font-bold text-slate-800 hover:underline text-left">
              {policy.name}
            </button>
            <span
              className={cn(
                "text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider border",
                policy.enforcementLevel === "block"
                  ? "bg-rose-50 text-rose-600 border-rose-200"
                  : policy.enforcementLevel === "warn"
                    ? "bg-amber-50 text-amber-600 border-amber-200"
                    : "bg-slate-50 text-slate-500 border-slate-200",
              )}
            >
              {policy.enforcementLevel}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 line-clamp-2">{policy.description}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggle}
            className={cn(
              "w-12 h-6 rounded-full p-0.5 flex items-center transition-all",
              policy.enabled
                ? "bg-emerald-500/20 border border-emerald-500/30"
                : "bg-slate-200 border border-slate-300",
            )}
          >
            <div
              className={cn(
                "w-5 h-5 rounded-full transition-all flex items-center justify-center",
                policy.enabled ? "bg-emerald-500 translate-x-6" : "bg-slate-400 translate-x-0",
              )}
            >
              {policy.enabled ? (
                <Power className="w-3 h-3 text-white" />
              ) : (
                <PowerOff className="w-3 h-3 text-white" />
              )}
            </div>
          </button>
          <button
            onClick={onDelete}
            className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-[10px]">
        <div>
          <div className="text-slate-400 uppercase tracking-widest font-bold mb-1">Threshold</div>
          <div className="text-slate-700 font-semibold tabular-nums">≥ {policy.blockThreshold}</div>
        </div>
        <div>
          <div className="text-slate-400 uppercase tracking-widest font-bold mb-1">Domains</div>
          <div className="text-slate-700 font-semibold">{policy.blockedDomains.length}</div>
        </div>
        <div>
          <div className="text-slate-400 uppercase tracking-widest font-bold mb-1">Scope</div>
          <div className="text-slate-700 font-semibold capitalize">{policy.scope}</div>
        </div>
      </div>
    </div>
  );
}

function PolicyEditor({
  policy,
  onClose,
  onSave,
}: {
  policy: Policy | null;
  onClose: () => void;
  onSave: (data: Partial<Policy>) => void;
}) {
  const [name, setName] = useState(policy?.name ?? "");
  const [description, setDescription] = useState(policy?.description ?? "");
  const [threshold, setThreshold] = useState(policy?.blockThreshold ?? 60);
  const [domains, setDomains] = useState((policy?.blockedDomains ?? []).join("\n"));
  const [enforcement, setEnforcement] = useState<Policy["enforcementLevel"]>(
    policy?.enforcementLevel ?? "warn",
  );
  const [scope, setScope] = useState<Policy["scope"]>(policy?.scope ?? "all");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Name required");
    onSave({
      name: name.trim(),
      description: description.trim(),
      blockThreshold: threshold,
      blockedDomains: domains
        .split("\n")
        .map((d) => d.trim())
        .filter(Boolean),
      enforcementLevel: enforcement,
      scope,
      enabled: policy?.enabled ?? true,
    });
  };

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
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="text-sm font-bold text-slate-800">
            {policy ? "Edit policy" : "New policy"}
          </div>
          <button onClick={onClose}>
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <Field label="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Block PII to public AI"
              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </Field>
          <Field label="Description">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Prevents employees from pasting PII into ChatGPT, Claude, Gemini, etc."
              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={`Risk threshold: ${threshold}`}>
              <input
                type="range"
                min={0}
                max={100}
                value={threshold}
                onChange={(e) => setThreshold(parseInt(e.target.value))}
                className="w-full"
              />
            </Field>
            <Field label="Enforcement">
              <select
                value={enforcement}
                onChange={(e) => setEnforcement(e.target.value as Policy["enforcementLevel"])}
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm focus:border-slate-400 focus:outline-none"
              >
                <option value="monitor">Monitor</option>
                <option value="warn">Warn</option>
                <option value="block">Block</option>
              </select>
            </Field>
          </div>
          <Field label="Scope">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as Policy["scope"])}
              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm focus:border-slate-400 focus:outline-none"
            >
              <option value="all">All users</option>
              <option value="department">Specific departments</option>
              <option value="user">Specific users</option>
            </select>
          </Field>
          <Field label="Blocked domains (one per line)">
            <textarea
              value={domains}
              onChange={(e) => setDomains(e.target.value)}
              rows={4}
              placeholder="chat.openai.com&#10;claude.ai&#10;gemini.google.com"
              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </Field>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-600 hover:border-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 bg-slate-900 text-white rounded-lg text-[11px] font-bold hover:bg-slate-800"
            >
              {policy ? "Save changes" : "Create policy"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">{label}</div>
      {children}
    </label>
  );
}
