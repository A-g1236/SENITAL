"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Settings as SettingsIcon,
  Mail,
  MessageSquare,
  Database,
  KeyRound,
  Plus,
  Trash2,
  ShieldOff,
  Copy,
  Check,
} from "lucide-react";
import { Panel, EmptyState, Skeleton } from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { cn, relativeTime } from "@/lib/utils";
import type { ApiKey } from "@/lib/types";
import { toast } from "sonner";

export default function SettingsView() {
  const [orgName, setOrgName] = useState("Acme Corp");
  const [retentionDays, setRetentionDays] = useState(90);
  const [smtpHost, setSmtpHost] = useState("smtp.acme.com");
  const [slackWebhook, setSlackWebhook] = useState("");
  const [enableSlack, setEnableSlack] = useState(false);

  const save = () => toast.success("Settings saved");

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel
          title="Organization"
          badge="GENERAL"
          icon={<SettingsIcon className="w-3.5 h-3.5" />}
        >
          <div className="space-y-4">
            <Field label="Organization name">
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </Field>
            <Field label={`Incident retention: ${retentionDays} days`}>
              <input
                type="range"
                min={30}
                max={365}
                step={30}
                value={retentionDays}
                onChange={(e) => setRetentionDays(parseInt(e.target.value))}
                className="w-full"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Older incidents are archived. Compliance reports remain available indefinitely.
              </div>
            </Field>
          </div>
        </Panel>

        <Panel title="Email Notifications" badge="SMTP" icon={<Mail className="w-3.5 h-3.5" />}>
          <div className="space-y-4">
            <Field label="SMTP host">
              <input
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.example.com"
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </Field>
            <Field label="Send digests to (one address per line)">
              <textarea
                rows={3}
                placeholder="security@acme.com&#10;compliance@acme.com"
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Slack Integration" badge="WEBHOOK" icon={<MessageSquare className="w-3.5 h-3.5" />}>
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableSlack}
                onChange={(e) => setEnableSlack(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              <span className="text-sm text-slate-700">Send high-risk incidents to Slack</span>
            </label>
            <Field label="Webhook URL">
              <input
                value={slackWebhook}
                onChange={(e) => setSlackWebhook(e.target.value)}
                placeholder="https://hooks.slack.com/services/…"
                disabled={!enableSlack}
                className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 disabled:text-slate-400"
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Storage" badge="POSTGRES" icon={<Database className="w-3.5 h-3.5" />}>
          <div className="space-y-3 text-[11px]">
            <Stat label="Active connections" value="12 / 50" />
            <Stat label="DB size" value="1.4 GB" />
            <Stat label="Last backup" value="3h ago" />
            <Stat label="Replication lag" value="< 100 ms" />
          </div>
        </Panel>
      </div>

      <ApiKeysPanel />

      <div className="flex justify-end">
        <button
          onClick={save}
          className="px-5 py-2 bg-slate-900 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-slate-800"
        >
          Save settings
        </button>
      </div>
    </motion.div>
  );
}

function ApiKeysPanel() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [revealed, setRevealed] = useState<{ id: string; plaintext: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    try {
      const d = await apiFetch<{ keys: ApiKey[] }>("/api/v1/api-keys");
      setKeys(d.keys);
    } catch {
      // Endpoint missing in mock-only mode → quiet fail
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    if (!newLabel.trim()) return toast.error("Label required");
    setCreating(true);
    try {
      const d = await apiFetch<{ key: ApiKey }>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({ label: newLabel.trim() }),
      });
      if (d.key.plaintextKey) {
        setRevealed({ id: d.key.id, plaintext: d.key.plaintextKey });
      }
      setNewLabel("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await apiFetch(`/api/v1/api-keys/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "revoke" }),
      });
      toast.success("Key revoked");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/v1/api-keys/${id}`, { method: "DELETE" });
      toast.success("Key deleted");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const copy = async () => {
    if (!revealed) return;
    await navigator.clipboard.writeText(revealed.plaintext);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Panel
      title="Agent API Keys"
      badge={`${keys.length}`}
      icon={<KeyRound className="w-3.5 h-3.5" />}
      action={
        <div className="flex items-center gap-2">
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
            placeholder="Label, e.g. prod-fleet"
            className="bg-white border border-slate-200 rounded-md px-2.5 py-1 text-[11px] focus:border-slate-400 focus:outline-none"
          />
          <button
            onClick={create}
            disabled={creating || !newLabel.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 text-white rounded-md text-[11px] font-bold uppercase tracking-wider hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" />
            {creating ? "Issuing…" : "Issue"}
          </button>
        </div>
      }
    >
      {revealed && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 mb-1">
            Copy now — this key will not be shown again
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-[11px] font-mono text-slate-700 bg-white border border-emerald-200 rounded px-2 py-1.5 break-all">
              {revealed.plaintext}
            </code>
            <button
              onClick={copy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 text-white rounded-md text-[11px] font-bold"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              onClick={() => setRevealed(null)}
              className="text-slate-400 hover:text-slate-600 text-[11px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <Skeleton className="h-24 w-full" />
      ) : keys.length === 0 ? (
        <EmptyState
          icon={<KeyRound className="w-6 h-6" />}
          title="No agent keys issued"
          description="Issue a key per environment (dev / staging / prod-fleet) and rotate quarterly."
        />
      ) : (
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-200">
              {["Label", "Key", "Last used", "Requests", "Status", ""].map((h) => (
                <th
                  key={h}
                  className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {keys.map((k) => (
              <tr key={k.id} className="group">
                <td className="py-2.5 pr-4 text-[12px] font-semibold text-slate-700">{k.label}</td>
                <td className="py-2.5 pr-4 text-[11px] font-mono text-slate-500">{k.maskedKey}</td>
                <td className="py-2.5 pr-4 text-[11px] text-slate-500">
                  {k.lastUsedAt ? relativeTime(k.lastUsedAt) : "—"}
                </td>
                <td className="py-2.5 pr-4 text-[11px] font-mono text-slate-600 tabular-nums">
                  {k.requestCount}
                </td>
                <td className="py-2.5 pr-4">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider",
                      k.status === "active" ? "text-emerald-600" : "text-rose-600",
                    )}
                  >
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        k.status === "active" ? "bg-emerald-500" : "bg-rose-500",
                      )}
                    />
                    {k.status}
                  </span>
                </td>
                <td className="py-2.5 text-right">
                  <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {k.status === "active" && (
                      <button
                        onClick={() => revoke(k.id)}
                        title="Revoke"
                        className="p-1.5 text-slate-400 hover:text-amber-600"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => remove(k.id)}
                      title="Delete"
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono font-semibold text-slate-700 tabular-nums">{value}</span>
    </div>
  );
}
