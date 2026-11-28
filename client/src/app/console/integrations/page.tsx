"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Plug, AlertTriangle, Settings, X, Activity } from "lucide-react";
import { toast } from "sonner";

import { secureFetch } from "@/lib/api";
import { PageHeader, GhostButton } from "../_components/PageHeader";

interface IntegrationConfig {
  endpoint?: string;
  endpointUrl?: string;
  apiToken?: string;
  channel?: string;
  configured?: boolean;
}

interface IntegrationDef {
  id: string;
  name: string;
  category: "siem" | "identity" | "ticketing" | "notification";
  description: string;
  enabled: boolean;
  config?: IntegrationConfig;
}

const CATEGORY_LABEL: Record<IntegrationDef["category"], string> = {
  siem: "SIEM",
  identity: "Identity",
  ticketing: "Ticketing",
  notification: "Notifications",
};

export default function IntegrationsPage() {
  const [items, setItems] = useState<IntegrationDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Configuration modal state
  const [editing, setEditing] = useState<IntegrationDef | null>(null);
  const [endpointUrl, setEndpointUrl] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [channel, setChannel] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await secureFetch<{ integrations?: IntegrationDef[] } | IntegrationDef[]>("/api/v1/integrations");
      setItems(Array.isArray(data) ? data : (data.integrations ?? []));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load integrations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const toggle = async (item: IntegrationDef) => {
    const nextEnabled = !item.enabled;
    try {
      await secureFetch("/api/v1/integrations", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, enabled: nextEnabled, config: item.config ?? {} }),
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, enabled: nextEnabled } : i)));
      toast.success(`${item.name} ${nextEnabled ? "enabled" : "disabled"}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update connector");
    }
  };

  const openConfig = (item: IntegrationDef) => {
    setEditing(item);
    setEndpointUrl(item.config?.endpoint ?? item.config?.endpointUrl ?? "");
    setApiToken("");
    setChannel(item.config?.channel ?? "");
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const configPayload = {
      endpoint: endpointUrl.trim(),
      channel: channel.trim(),
      ...(apiToken.trim() ? { secret: apiToken.trim() } : {}),
    };
    try {
      const res = await secureFetch<{ integration?: IntegrationDef }>("/api/v1/integrations", {
        method: "PATCH",
        body: JSON.stringify({ id: editing.id, enabled: editing.enabled, config: configPayload }),
      });
      const updated = res.integration ?? { ...editing, config: { endpoint: endpointUrl.trim(), channel: channel.trim(), configured: true } };
      setItems((prev) => prev.map((i) => (i.id === editing.id ? updated : i)));
      toast.success(`${editing.name} configuration saved`);
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!editing) return;
    setTesting(true);
    try {
      await secureFetch("/api/v1/integrations", {
        method: "PATCH",
        body: JSON.stringify({
          id: editing.id,
          enabled: editing.enabled,
          config: {
            endpoint: endpointUrl.trim(),
            channel: channel.trim(),
            ...(apiToken.trim() ? { secret: apiToken.trim() } : {}),
          },
        }),
      });
      const res = await secureFetch<{ ok?: boolean; status?: string; message?: string }>(
        `/api/v1/integrations/${encodeURIComponent(editing.id)}/test`,
        {
          method: "POST",
        }
      );
      toast.success(res.message || `${editing.name} connection verified`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  const grouped = items.reduce<Record<string, IntegrationDef[]>>((acc, i) => {
    (acc[i.category] = acc[i.category] ?? []).push(i);
    return acc;
  }, {});

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Connect Sentinel to the rest of your security stack."
        badge={`${items.filter((i) => i.enabled).length} enabled`}
        actions={
          <GhostButton onClick={() => items[0] && openConfig(items[0])}>
            <Settings size={16} /> Connector settings
          </GhostButton>
        }
      />

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="tac-card-low p-4 h-28 animate-pulse" />
          ))}
        </div>
      ) : (
        Object.entries(grouped).map(([cat, defs]) => (
          <section key={cat} className="space-y-3">
            <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)]">
              {CATEGORY_LABEL[cat as IntegrationDef["category"]] || cat}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {defs.map((i) => (
                <div key={i.id} className="tac-card-low p-4 flex items-start gap-3">
                  <Plug size={20} className="text-[var(--tac-primary)] mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-[var(--tac-on-surface)]">{i.name}</h4>
                      {i.enabled && <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />}
                    </div>
                    <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{i.description}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggle(i)}
                        className={`px-3 py-1 rounded text-xs font-semibold border cursor-pointer ${
                          i.enabled
                            ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                            : "border-[var(--tac-outline-variant)] text-[var(--tac-on-surface-variant)] hover:bg-[var(--tac-surface-container-high)]"
                        }`}
                      >
                        {i.enabled ? "Enabled" : "Connect"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openConfig(i)}
                        className="px-3 py-1 rounded text-xs border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface)] hover:bg-[var(--tac-surface-container-high)] cursor-pointer"
                      >
                        Configure
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setEditing(null)} />
          <form
            onSubmit={handleSaveConfig}
            className="relative tac-card w-full max-w-md p-6 shadow-2xl space-y-4 bg-[var(--tac-surface)] border border-[var(--tac-outline-variant)] rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--tac-outline-variant)] pb-3">
              <h4 className="tac-h3 flex items-center gap-2">
                <Plug size={16} className="text-[var(--tac-primary)]" /> Configure {editing.name}
              </h4>
              <button type="button" onClick={() => setEditing(null)} className="text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-on-surface)]">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block tac-label-caps mb-1">Webhook / Endpoint URL</label>
                <input
                  type="url"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://hooks.example.com/services/..."
                  className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                />
              </div>
              <div>
                <label className="block tac-label-caps mb-1">API Token / Secret</label>
                <input
                  type="password"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm tac-mono text-[var(--tac-on-surface)] outline-none"
                />
              </div>
              <div>
                <label className="block tac-label-caps mb-1">Channel / Target</label>
                <input
                  type="text"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="#sec-alerts or index-name"
                  className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--tac-outline-variant)]">
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTestConnection()}
                className="px-3 py-2 rounded border border-[var(--tac-outline-variant)] text-xs font-semibold text-[var(--tac-on-surface)] hover:bg-[var(--tac-surface-container-high)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Activity size={14} /> {testing ? "Testing..." : "Test Connection"}
              </button>
              <div className="flex items-center gap-2">
                <GhostButton onClick={() => setEditing(null)}>Cancel</GhostButton>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold px-4 py-2 rounded hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
