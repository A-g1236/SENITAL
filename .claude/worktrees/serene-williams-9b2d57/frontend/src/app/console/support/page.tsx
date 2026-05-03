"use client";

import { BookOpen, LifeBuoy, MessageSquare, PhoneCall, ShieldCheck } from "lucide-react";

import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";

const CHANNELS = [
  { title: "Priority SOC support", detail: "15-minute response for critical production incidents.", icon: PhoneCall },
  { title: "Implementation office hours", detail: "Architecture, deployment, and policy tuning sessions.", icon: MessageSquare },
  { title: "Security review lane", detail: "Evidence pack prep for enterprise procurement and audit.", icon: ShieldCheck },
];

export default function SupportPage() {
  return (
    <>
      <PageHeader
        title="Support"
        description="Enterprise response paths for deployment, production issues, and compliance reviews."
        actions={
          <>
            <GhostButton><BookOpen size={16} /> Knowledge base</GhostButton>
            <PrimaryButton><LifeBuoy size={16} /> Open case</PrimaryButton>
          </>
        }
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CHANNELS.map(({ title, detail, icon: Icon }) => (
          <section key={title} className="tac-card-low p-5">
            <Icon size={22} className="text-[var(--tac-primary)] mb-4" />
            <h3 className="tac-h3">{title}</h3>
            <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-2">{detail}</p>
            <button className="mt-4 px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] hover:bg-white/5 tac-body-sm">
              Contact
            </button>
          </section>
        ))}
      </div>
      <section className="tac-card p-6">
        <h3 className="tac-h3 mb-3">Current service levels</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Metric label="P1 Response" value="15m" />
          <Metric label="P2 Response" value="1h" />
          <Metric label="Uptime Target" value="99.9%" />
          <Metric label="Evidence SLA" value="24h" />
        </div>
      </section>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="tac-card-low p-4">
      <div className="tac-label-caps text-[var(--tac-on-surface-variant)]">{label}</div>
      <div className="tac-h2 mt-1 text-[var(--tac-primary)]">{value}</div>
    </div>
  );
}
