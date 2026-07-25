"use client";

import { useState } from "react";
import { CheckCircle2, Plug, AlertTriangle, Settings } from "lucide-react";

import { PageHeader, GhostButton } from "../_components/PageHeader";

interface IntegrationDef {
  id: string;
  name: string;
  category: "siem" | "identity" | "ticketing" | "notification";
  description: string;
  enabled: boolean;
}

const SEED: IntegrationDef[] = [
  { id: "splunk", name: "Splunk Enterprise", category: "siem", description: "Forward events via HEC for long-term retention and correlation.", enabled: true },
  { id: "elk", name: "Elastic / OpenSearch", category: "siem", description: "Bulk-index incidents to your existing security data lake.", enabled: false },
  { id: "datadog", name: "Datadog Logs", category: "siem", description: "Stream Sentinel telemetry to Datadog for dashboards & SLOs.", enabled: false },
  { id: "okta", name: "Okta", category: "identity", description: "SCIM directory sync + SSO for the administrative console.", enabled: true },
  { id: "azure-ad", name: "Microsoft Entra ID", category: "identity", description: "User/group provisioning and SAML SSO.", enabled: false },
  { id: "jira", name: "Jira Service Management", category: "ticketing", description: "Open tickets from incidents with full evidence attachments.", enabled: false },
  { id: "servicenow", name: "ServiceNow ITSM", category: "ticketing", description: "Bi-directional incident sync with the SOC queue.", enabled: false },
  { id: "slack", name: "Slack", category: "notification", description: "Channel + DM alerts for criticals and escalations.", enabled: true },
  { id: "pagerduty", name: "PagerDuty", category: "notification", description: "Page on-call analysts when incidents exceed severity thresholds.", enabled: false },
];

const CATEGORY_LABEL: Record<IntegrationDef["category"], string> = {
  siem: "SIEM",
  identity: "Identity",
  ticketing: "Ticketing",
  notification: "Notifications",
};

export default function IntegrationsPage() {
  const [items, setItems] = useState<IntegrationDef[]>(SEED);

  const toggle = (id: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, enabled: !i.enabled } : i)));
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
        actions={<GhostButton><Settings size={16} /> Connector settings</GhostButton>}
      />

      <div className="tac-card p-3 border-[var(--tac-tertiary)]/40 flex items-center gap-2 text-[var(--tac-tertiary)] tac-body-sm">
        <AlertTriangle size={16} />
        Connectors here are UI-wired only. Backend dispatcher implementation lands with the SIEM milestone.
      </div>

      {Object.entries(grouped).map(([cat, defs]) => (
        <section key={cat} className="space-y-3">
          <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)]">{CATEGORY_LABEL[cat as IntegrationDef["category"]]}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {defs.map((i) => (
              <div key={i.id} className="tac-card-low p-4 flex items-start gap-3">
                <Plug size={20} className="text-[var(--tac-primary)] mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-[var(--tac-on-surface)]">{i.name}</h4>
                    {i.enabled && <CheckCircle2 size={14} className="text-emerald-400" />}
                  </div>
                  <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{i.description}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      onClick={() => toggle(i.id)}
                      className={`px-3 py-1 rounded text-xs font-semibold border ${i.enabled ? "border-emerald-400/50 text-emerald-300 bg-emerald-400/10" : "border-[var(--tac-outline-variant)] text-[var(--tac-on-surface-variant)]"}`}
                    >
                      {i.enabled ? "Enabled" : "Connect"}
                    </button>
                    <button className="px-3 py-1 rounded text-xs border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface-variant)] hover:bg-white/5">
                      Configure
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
