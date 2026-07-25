"use client";

import { BookOpen, Code2, Download, FileLock2, Server, TerminalSquare } from "lucide-react";

import { PageHeader, GhostButton } from "../_components/PageHeader";

const DOCS = [
  { title: "Deployment guide", detail: "MSI, pkg, launchd, systemd, and MDM rollout notes.", icon: Server },
  { title: "Policy model", detail: "Scopes, block thresholds, domain controls, and enforcement levels.", icon: FileLock2 },
  { title: "API reference", detail: "Heartbeat, devices, incidents, policies, reports, and auth.", icon: Code2 },
  { title: "Runbooks", detail: "Endpoint offline, critical incident, policy drift, and SIEM outage.", icon: TerminalSquare },
];

export default function DocsPage() {
  return (
    <>
      <PageHeader
        title="Documentation"
        description="Operational references for administrators, deployment engineers, and SOC analysts."
        actions={<GhostButton><Download size={16} /> Export docs</GhostButton>}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DOCS.map(({ title, detail, icon: Icon }) => (
          <section key={title} className="tac-card-low p-5 flex items-start gap-4 hover:bg-white/5 transition-colors">
            <div className="h-10 w-10 rounded bg-[var(--tac-primary)]/15 text-[var(--tac-primary)] flex items-center justify-center shrink-0">
              <Icon size={20} />
            </div>
            <div>
              <h3 className="tac-h3">{title}</h3>
              <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{detail}</p>
              <button className="mt-3 tac-body-sm text-[var(--tac-primary)] hover:underline flex items-center gap-1">
                <BookOpen size={14} /> Open
              </button>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
