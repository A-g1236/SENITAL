"use client";

import { useState } from "react";
import { BookOpen, Code2, Download, FileLock2, Server, TerminalSquare, X } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, GhostButton } from "../_components/PageHeader";

interface DocSection {
  id: string;
  title: string;
  detail: string;
  icon: typeof Server;
  content: string;
}

const DOCS: DocSection[] = [
  {
    id: "deploy",
    title: "Deployment guide",
    detail: "Windows PowerShell, macOS/Linux launchd/systemd, and MDM rollout notes.",
    icon: Server,
    content: `# SENITAL Endpoint Agent Deployment\n\n## Windows (PowerShell)\n$env:SENTINEL_SERVER_URL="http://<SERVER>:8000"\n$env:SENTINEL_API_KEY="<ENROLLMENT_KEY>"\nirm http://<DASHBOARD>:3000/install.ps1 | iex\n\n## macOS / Linux\ncurl -fsSL http://<DASHBOARD>:3000/install.sh | SENTINEL_SERVER_URL=http://<SERVER>:8000 SENTINEL_API_KEY=<ENROLLMENT_KEY> bash\n\nAgents verify TLS/mTLS certificates if SENTINEL_TLS_CERT / SENTINEL_TLS_CA are configured.`,
  },
  {
    id: "policy",
    title: "Policy model",
    detail: "Scopes, block thresholds, domain controls, and enforcement levels.",
    icon: FileLock2,
    content: `# Policy & Shadow AI Model\n\n- Enforcement Levels: monitor, warn, block\n- Block Threshold: 0-100 risk score cutoff (default 60)\n- Blocked Domains: synced on every heartbeat; enforced via hosts sinkhole & network monitor\n- Blocked Processes: disallowed local AI binaries & desktop apps`,
  },
  {
    id: "api",
    title: "API reference",
    detail: "Heartbeat, devices, incidents, policies, reports, and auth.",
    icon: Code2,
    content: `# Core API Endpoints\n\n- POST /api/login — JWT authentication\n- POST /api/sentinel/v1/heartbeat — Agent telemetry & policy sync (X-Sentinel-Agent-Key)\n- POST /api/sentinel/v1/scan — Inline DLP + Shadow AI scanning\n- GET  /api/sentinel/v1/shadow-ai/catalog & POST /shadow-ai/toggle — Shadow AI controls\n- GET  /api/sentinel/v1/reports/{weekly-summary.pdf|compliance.pdf|incidents.csv}`,
  },
  {
    id: "runbooks",
    title: "Runbooks",
    detail: "Endpoint offline, critical incident, policy drift, and SIEM outage.",
    icon: TerminalSquare,
    content: `# SOC Runbooks\n\n1. Critical DLP Incident: Inspect payload snippet in Endpoint Incidents, dispatch run_scan or isolate_network, then resolve with audit notes.\n2. Shadow AI Spike: Toggle the service in Shadow AI Blocker; agents pull updated blockedDomains on next heartbeat.\n3. Offline Agent: Check user-mode task/service logs and verify X-Sentinel-Agent-Key has not been revoked.`,
  },
];

export default function DocsPage() {
  const [activeDoc, setActiveDoc] = useState<DocSection | null>(null);

  const exportAllDocs = () => {
    const md = DOCS.map((d) => d.content).join("\n\n---\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "senital-operations-guide.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded senital-operations-guide.md");
  };

  return (
    <>
      <PageHeader
        title="Documentation"
        description="Operational references for administrators, deployment engineers, and SOC analysts."
        actions={<GhostButton onClick={exportAllDocs}><Download size={16} /> Export docs</GhostButton>}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DOCS.map((doc) => {
          const Icon = doc.icon;
          return (
            <section key={doc.id} className="tac-card-low p-5 flex items-start gap-4 hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors">
              <div className="h-10 w-10 rounded bg-[var(--tac-primary)]/15 text-[var(--tac-primary)] flex items-center justify-center shrink-0">
                <Icon size={20} />
              </div>
              <div>
                <h3 className="tac-h3">{doc.title}</h3>
                <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-1">{doc.detail}</p>
                <button
                  onClick={() => setActiveDoc(doc)}
                  className="mt-3 tac-body-sm text-[var(--tac-primary)] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <BookOpen size={14} /> Open
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={() => setActiveDoc(null)}>
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{activeDoc.title}</h3>
              <button onClick={() => setActiveDoc(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <pre className="p-5 text-xs font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 max-h-[65vh] overflow-y-auto">
              {activeDoc.content}
            </pre>
          </div>
        </div>
      )}
    </>
  );
}
