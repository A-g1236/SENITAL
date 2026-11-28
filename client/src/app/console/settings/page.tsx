"use client";

import { useEffect, useState } from "react";
import { Settings as SettingsIcon, KeyRound, ShieldCheck, Bell, ServerCog, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { secureFetch } from "@/lib/api";
import { PageHeader, PrimaryButton } from "../_components/PageHeader";

interface TenantSettings {
  maintenanceMode: boolean;
  autoUpdateAgents: boolean;
  maxTokenLimit: number;
  auditRetentionDays: number;
  tenantId: string;
  region: string;
  compliancePosture: string;
  ssoProvider: string;
  mfaRequired: boolean;
  sessionTtlHours: number;
  criticalAlertChannel: string;
  dailyDigestEmail: string;
  quietHours: string;
  reportSchedule: string;
}

const DEFAULT_SETTINGS: TenantSettings = {
  maintenanceMode: false,
  autoUpdateAgents: true,
  maxTokenLimit: 8192,
  auditRetentionDays: 180,
  tenantId: "ten_default",
  region: "us-east-1",
  compliancePosture: "SOC2 Type II · ISO 27001",
  ssoProvider: "Okta · SAML 2.0",
  mfaRequired: true,
  sessionTtlHours: 8,
  criticalAlertChannel: "Slack #sec-critical · PagerDuty",
  dailyDigestEmail: "security@example.com",
  quietHours: "22:00 – 06:00",
  reportSchedule: "weekly_monday_0600",
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<TenantSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    secureFetch<Partial<TenantSettings>>("/api/v1/settings")
      .then((data) => {
        setSettings((prev) => ({ ...prev, ...data }));
        setError(null);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Failed to load settings");
      })
      .finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof TenantSettings>(key: K, value: TenantSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await secureFetch<Partial<TenantSettings>>("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
      setSettings((prev) => ({ ...prev, ...updated }));
      toast.success("Settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Tenant-level configuration, secrets, and operational toggles."
        actions={
          <PrimaryButton onClick={() => void handleSave()}>
            <SettingsIcon size={16} /> {saving ? "Saving..." : "Save changes"}
          </PrimaryButton>
        }
      />

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="tac-card p-6 h-56 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Section title="Operations" icon={ServerCog}>
            <Toggle
              label="Global maintenance mode"
              sub="Suspend non-critical jobs across the fleet."
              value={settings.maintenanceMode}
              onChange={(v) => update("maintenanceMode", v)}
              tone="error"
            />
            <Toggle
              label="Auto-update agents"
              sub="Roll out signed agent releases on the stable channel."
              value={settings.autoUpdateAgents}
              onChange={(v) => update("autoUpdateAgents", v)}
            />
            <Slider
              label="Max token limit (DLP scan)"
              value={settings.maxTokenLimit}
              min={1024}
              max={32768}
              step={1024}
              onChange={(v) => update("maxTokenLimit", v)}
            />
          </Section>

          <Section title="Retention & compliance" icon={ShieldCheck}>
            <Slider
              label="Audit log retention (days)"
              value={settings.auditRetentionDays}
              min={30}
              max={730}
              step={30}
              onChange={(v) => update("auditRetentionDays", v)}
            />
            <ReadField label="Tenant ID" value={settings.tenantId} mono />
            <EditField label="Region" value={settings.region} onChange={(v) => update("region", v)} />
            <EditField label="Compliance posture" value={settings.compliancePosture} onChange={(v) => update("compliancePosture", v)} />
            <EditField label="Report schedule" value={settings.reportSchedule} onChange={(v) => update("reportSchedule", v)} mono />
          </Section>

          <Section title="Authentication" icon={KeyRound}>
            <EditField label="SSO Provider" value={settings.ssoProvider} onChange={(v) => update("ssoProvider", v)} />
            <Toggle
              label="MFA enforcement"
              sub="Require multi-factor authentication for administrators."
              value={settings.mfaRequired}
              onChange={(v) => update("mfaRequired", v)}
            />
            <Slider
              label="Session TTL (hours)"
              value={settings.sessionTtlHours}
              min={1}
              max={72}
              step={1}
              onChange={(v) => update("sessionTtlHours", v)}
            />
          </Section>

          <Section title="Notifications" icon={Bell}>
            <EditField label="Critical alerts" value={settings.criticalAlertChannel} onChange={(v) => update("criticalAlertChannel", v)} />
            <EditField label="Daily digest" value={settings.dailyDigestEmail} onChange={(v) => update("dailyDigestEmail", v)} />
            <EditField label="Quiet hours" value={settings.quietHours} onChange={(v) => update("quietHours", v)} />
          </Section>
        </div>
      )}
    </>
  );
}

function Section({
  title, icon: Icon, children,
}: {
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="tac-card p-6 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Icon size={18} className="text-[var(--tac-primary)]" />
        <h3 className="tac-h3">{title}</h3>
      </div>
      {children}
    </section>
  );
}

function Toggle({
  label, sub, value, onChange, tone,
}: {
  label: string; sub: string; value: boolean; onChange: (v: boolean) => void; tone?: "error";
}) {
  return (
    <div className="tac-card-low p-4 flex items-center justify-between gap-4">
      <div>
        <div className="tac-body-md font-medium text-[var(--tac-on-surface)]">{label}</div>
        <div className="tac-body-sm text-[var(--tac-on-surface-variant)]">{sub}</div>
      </div>
      <label className="relative inline-flex items-center cursor-pointer shrink-0">
        <input type="checkbox" className="sr-only peer" checked={value} onChange={(e) => onChange(e.target.checked)} />
        <div
          className={
            `w-9 h-5 bg-[var(--tac-surface-container-highest)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-4 after:w-4 after:transition-all ` +
            (tone === "error" ? "peer-checked:bg-[var(--tac-error)]" : "peer-checked:bg-[var(--tac-primary)]")
          }
        />
      </label>
    </div>
  );
}

function Slider({
  label, value, onChange, min, max, step,
}: {
  label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number;
}) {
  return (
    <div className="tac-card-low p-4">
      <div className="flex justify-between mb-2">
        <span className="tac-body-md font-medium text-[var(--tac-on-surface)]">{label}</span>
        <span className="tac-mono text-[var(--tac-primary)]">{value.toLocaleString()}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step ?? 1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 bg-[var(--tac-surface-container-highest)] rounded-lg appearance-none cursor-pointer accent-[var(--tac-primary)]"
      />
    </div>
  );
}

function ReadField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between py-2 border-b border-[var(--tac-outline-variant)]/40">
      <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">{label}</span>
      <span className={`tac-body-sm text-[var(--tac-on-surface)] ${mono ? "tac-mono" : ""}`}>{value}</span>
    </div>
  );
}

function EditField({
  label, value, onChange, mono,
}: {
  label: string; value: string; onChange: (v: string) => void; mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 border-b border-[var(--tac-outline-variant)]/40">
      <label className="tac-body-sm text-[var(--tac-on-surface-variant)] shrink-0">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-2.5 py-1 text-xs text-[var(--tac-on-surface)] outline-none w-56 text-right ${mono ? "tac-mono" : ""}`}
      />
    </div>
  );
}
