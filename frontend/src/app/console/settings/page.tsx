"use client";

import { useState } from "react";
import { Settings as SettingsIcon, KeyRound, ShieldCheck, Bell, ServerCog } from "lucide-react";

import { PageHeader, PrimaryButton } from "../_components/PageHeader";

export default function SettingsPage() {
  const [maintenance, setMaintenance] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [tokenLimit, setTokenLimit] = useState(8192);
  const [retention, setRetention] = useState(180);

  return (
    <>
      <PageHeader
        title="Settings"
        description="Tenant-level configuration, secrets, and operational toggles."
        actions={<PrimaryButton><SettingsIcon size={16} /> Save changes</PrimaryButton>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Operations" icon={ServerCog}>
          <Toggle
            label="Global maintenance mode"
            sub="Suspend non-critical jobs across the fleet."
            value={maintenance}
            onChange={setMaintenance}
            tone="error"
          />
          <Toggle
            label="Auto-update agents"
            sub="Roll out signed agent releases on the stable channel."
            value={autoUpdate}
            onChange={setAutoUpdate}
          />
          <Slider
            label="Max token limit (DLP scan)"
            value={tokenLimit}
            min={1024}
            max={32768}
            step={1024}
            onChange={setTokenLimit}
          />
        </Section>

        <Section title="Retention & compliance" icon={ShieldCheck}>
          <Slider
            label="Audit log retention (days)"
            value={retention}
            min={30}
            max={730}
            step={30}
            onChange={setRetention}
          />
          <ReadField label="Tenant ID" value="ten_default" mono />
          <ReadField label="Region" value="us-east-1" />
          <ReadField label="Compliance posture" value="SOC2 Type II · ISO 27001 (in progress)" />
        </Section>

        <Section title="Authentication" icon={KeyRound}>
          <ReadField label="SSO" value="Okta · SAML 2.0" />
          <ReadField label="MFA enforcement" value="Required for admins" />
          <ReadField label="Session TTL" value="8 hours" mono />
        </Section>

        <Section title="Notifications" icon={Bell}>
          <ReadField label="Critical alerts" value="Slack #sec-critical · PagerDuty" />
          <ReadField label="Daily digest" value="security@example.com" />
          <ReadField label="Quiet hours" value="22:00 – 06:00 (analyst preferences override)" />
        </Section>
      </div>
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
    <div className="tac-card-low p-4 flex items-center justify-between">
      <div>
        <div className="tac-body-md font-medium text-[var(--tac-on-surface)]">{label}</div>
        <div className="tac-body-sm text-[var(--tac-on-surface-variant)]">{sub}</div>
      </div>
      <label className="relative inline-flex items-center cursor-pointer">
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
    <div className="flex justify-between py-2 border-b border-white/5">
      <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">{label}</span>
      <span className={`tac-body-sm text-[var(--tac-on-surface)] ${mono ? "tac-mono" : ""}`}>{value}</span>
    </div>
  );
}
