"use client";

import { useMemo, useState } from "react";
import {
  Bot, BrainCircuit, ChevronRight, Copy, FileSearch, LockKeyhole, Send,
  ShieldAlert, Sparkles, TerminalSquare, User,
} from "lucide-react";

import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  tag?: string;
}

const STARTER_MESSAGES: ChatMessage[] = [
  {
    id: "m1",
    role: "assistant",
    tag: "Sentinel AI",
    text: "I am watching the current fleet posture. Ask about incident clusters, policy drift, endpoint health, or response steps.",
  },
  {
    id: "m2",
    role: "assistant",
    tag: "Finding",
    text: "Top risk pattern: data movement events with high risk scores tend to concentrate around stale endpoints. Suggested next step: isolate the affected host, collect logs, then validate policy assignment.",
  },
];

const PROMPTS = [
  "Summarize critical incidents from the last 24 hours",
  "Which endpoints should I isolate first?",
  "Draft an executive incident report",
  "Show likely policy gaps in the fleet",
];

function synthesizeResponse(input: string): string {
  const q = input.toLowerCase();
  if (q.includes("isolate") || q.includes("endpoint") || q.includes("device")) {
    return "Recommended order: isolate hosts with critical risk score first, then stale devices with repeated incidents, then high-CPU endpoints showing process anomalies. Use the Devices page action rail to issue isolate/restart commands, and confirm heartbeat recovery after response.";
  }
  if (q.includes("report") || q.includes("executive")) {
    return "Executive draft: Sentinel maintained fleet visibility, blocked high-risk events, and preserved audit evidence. Include total devices, online coverage, critical incident count, blocked actions, and policy changes since the last reporting window.";
  }
  if (q.includes("policy") || q.includes("gap")) {
    return "Likely gaps: disabled policies, low block thresholds on high-risk groups, and unscoped domain controls. Review policy enforcement level, blocked domains, and scope values before broad rollout.";
  }
  if (q.includes("critical") || q.includes("incident")) {
    return "Critical incident triage: sort by risk score, confirm whether the action was blocked, inspect source/destination, then acknowledge or escalate. Cluster by user, hostname, and incident type before opening tickets.";
  }
  return "I can help triage that. Start with device status, incident severity, policy scope, and whether the action was blocked. Then I will propose a containment sequence and reporting language.";
}

export default function ConsoleChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(STARTER_MESSAGES);
  const [draft, setDraft] = useState("");

  const contextScore = useMemo(() => {
    const userMsgs = messages.filter((m) => m.role === "user").length;
    return Math.min(98, 72 + userMsgs * 6);
  }, [messages]);

  const submit = (text = draft) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const user: ChatMessage = { id: crypto.randomUUID(), role: "user", text: trimmed };
    const assistant: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      tag: "Analysis",
      text: synthesizeResponse(trimmed),
    };
    setMessages((prev) => [...prev, user, assistant]);
    setDraft("");
  };

  return (
    <>
      <PageHeader
        title="Sentinel AI Assistant"
        badge="Local analyst mode"
        description="A Stitch-style SOC copilot surface for investigation notes, response drafting, and guided triage."
        actions={
          <>
            <GhostButton><Copy size={16} /> Copy brief</GhostButton>
            <PrimaryButton onClick={() => submit("Summarize critical incidents from the last 24 hours")}>
              <Sparkles size={16} /> Generate brief
            </PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-[620px]">
        <aside className="xl:col-span-3 flex flex-col gap-4">
          <section className="tac-card-low p-4">
            <div className="flex items-center gap-2 mb-3">
              <BrainCircuit size={18} className="text-[var(--tac-primary)]" />
              <h3 className="tac-h3">Investigation context</h3>
            </div>
            <div className="space-y-3">
              <Signal label="Fleet telemetry" value={contextScore} />
              <Signal label="Policy evidence" value={84} />
              <Signal label="Audit readiness" value={91} />
            </div>
          </section>

          <section className="tac-card-low p-4">
            <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)] mb-3">Prompt deck</h3>
            <div className="flex flex-col gap-2">
              {PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => submit(p)}
                  className="text-left p-3 rounded border border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container)] hover:bg-white/5 transition-colors tac-body-sm flex items-center gap-2"
                >
                  <ChevronRight size={14} className="text-[var(--tac-primary)] shrink-0" />
                  {p}
                </button>
              ))}
            </div>
          </section>

          <section className="tac-card-low p-4">
            <h3 className="tac-label-caps text-[var(--tac-on-surface-variant)] mb-3">Guardrails</h3>
            <div className="space-y-2 tac-body-sm text-[var(--tac-on-surface-variant)]">
              <Line icon={LockKeyhole} text="PII redaction before export" />
              <Line icon={FileSearch} text="Evidence snippets only" />
              <Line icon={TerminalSquare} text="Command suggestions require approval" />
            </div>
          </section>
        </aside>

        <section className="xl:col-span-9 tac-card overflow-hidden flex flex-col">
          <div className="p-4 border-b border-white/10 bg-[var(--tac-surface-container-low)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bot size={20} className="text-[var(--tac-primary)]" />
              <div>
                <h3 className="tac-h3">Analyst workspace</h3>
                <p className="tac-body-sm text-[var(--tac-on-surface-variant)]">Operational assistant styled after the provided employee chat screens.</p>
              </div>
            </div>
            <span className="tac-pill tac-pill-online">Protected</span>
          </div>

          <div className="flex-1 overflow-auto p-6 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {m.role === "assistant" && (
                  <div className="h-8 w-8 rounded bg-[var(--tac-primary)]/15 text-[var(--tac-primary)] flex items-center justify-center shrink-0">
                    <Bot size={16} />
                  </div>
                )}
                <div className={`max-w-[72%] rounded border p-4 ${m.role === "user" ? "bg-[var(--tac-primary)] text-[var(--tac-on-primary)] border-[var(--tac-primary)]" : "bg-[var(--tac-surface-container-low)] text-[var(--tac-on-surface)] border-white/10"}`}>
                  {m.tag && <div className="tac-label-caps opacity-70 mb-2">{m.tag}</div>}
                  <p className="tac-body-md">{m.text}</p>
                </div>
                {m.role === "user" && (
                  <div className="h-8 w-8 rounded bg-[var(--tac-surface-container-high)] border border-[var(--tac-outline-variant)] flex items-center justify-center shrink-0">
                    <User size={16} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-white/10 bg-[var(--tac-surface-container-low)]">
            <div className="flex items-end gap-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder="Ask Sentinel AI to triage, summarize, or draft a response…"
                className="flex-1 min-h-14 max-h-32 resize-y bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded p-3 outline-none focus:border-[var(--tac-primary)] tac-body-md"
              />
              <button
                onClick={() => submit()}
                className="h-12 px-4 rounded bg-[var(--tac-primary)] text-[var(--tac-on-primary)] hover:bg-[var(--tac-primary-action)] hover:text-white flex items-center gap-2 font-semibold"
              >
                <Send size={16} /> Send
              </button>
            </div>
            <div className="mt-2 tac-body-sm text-[var(--tac-on-surface-variant)] flex items-center gap-2">
              <ShieldAlert size={14} className="text-[var(--tac-tertiary)]" />
              Generated responses are local UI assistance; verify containment actions before execution.
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function Signal({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between tac-body-sm mb-1">
        <span className="text-[var(--tac-on-surface-variant)]">{label}</span>
        <span className="tac-mono text-[var(--tac-primary)]">{value}%</span>
      </div>
      <div className="h-1.5 bg-[var(--tac-surface-container-highest)] rounded-full overflow-hidden">
        <div className="h-full bg-[var(--tac-primary)]" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Line({ icon: Icon, text }: { icon: React.ComponentType<{ size?: number; className?: string }>; text: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon size={14} className="text-[var(--tac-primary)]" />
      <span>{text}</span>
    </div>
  );
}
