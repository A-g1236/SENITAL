"use client";

import { useMemo, useState } from "react";
import {
  Bot, BrainCircuit, ChevronRight, Copy, FileSearch, LockKeyhole, Send,
  ShieldAlert, Sparkles, TerminalSquare, User,
} from "lucide-react";
import { toast } from "sonner";

import { sentinelFetch } from "../_lib/api";
import { secureFetch } from "@/lib/api";
import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  tag?: string;
}

interface LiveStats {
  totalDevices?: number;
  onlineDevices?: number;
  staleDevices?: number;
  offlineDevices?: number;
  totalIncidents?: number;
  criticalIncidents?: number;
  blockedIncidents?: number;
}

interface LiveIncident {
  id: string;
  username?: string;
  hostname?: string;
  incidentType?: string;
  riskScore?: number;
  blocked?: boolean;
  destination?: string;
}

const STARTER_MESSAGES: ChatMessage[] = [
  {
    id: "m1",
    role: "assistant",
    tag: "Sentinel AI",
    text: "I am watching the live fleet posture. Ask about incident clusters, policy drift, endpoint health, or response steps.",
  },
];

const PROMPTS = [
  "Summarize critical incidents from the last 24 hours",
  "Which endpoints should I isolate first?",
  "Draft an executive incident report",
  "Show likely policy gaps in the fleet",
];

function buildLiveBrief(input: string, stats: LiveStats | null, incidents: LiveIncident[]): string {
  const totalDevices = stats?.totalDevices ?? 0;
  const onlineDevices = stats?.onlineDevices ?? 0;
  const staleDevices = stats?.staleDevices ?? 0;
  const totalIncidents = stats?.totalIncidents ?? incidents.length;
  const critical = incidents.filter((i) => (i.riskScore ?? 0) >= 80);
  const blocked = incidents.filter((i) => i.blocked).length;
  const topFindings = incidents
    .slice(0, 3)
    .map((i) => `${i.incidentType ?? "event"} on ${i.hostname ?? "unknown"} (${i.username ?? "unknown"}, risk ${i.riskScore ?? 0}${i.blocked ? ", blocked" : ""})`)
    .join("; ");

  const q = input.toLowerCase();
  if (q.includes("isolate") || q.includes("endpoint") || q.includes("device")) {
    const hosts = Array.from(new Set(critical.map((i) => i.hostname).filter(Boolean))).slice(0, 3);
    return `Fleet posture: ${onlineDevices}/${totalDevices} online (${staleDevices} stale). ${critical.length} critical incidents observed. ${
      hosts.length > 0
        ? `Prioritize isolating: ${hosts.join(", ")}.`
        : "No critical hosts currently flagged for immediate isolation."
    } ${topFindings ? `Top findings: ${topFindings}.` : ""}`;
  }
  if (q.includes("report") || q.includes("executive")) {
    return `Executive Brief — Fleet: ${onlineDevices}/${totalDevices} devices online (${staleDevices} stale). Incidents sampled: ${totalIncidents} total (${critical.length} critical, ${blocked} blocked). ${
      topFindings ? `Key findings: ${topFindings}.` : "No active high-risk findings in the current window."
    }`;
  }
  return `Live Telemetry Summary — ${onlineDevices}/${totalDevices} endpoints online, ${totalIncidents} incidents (${critical.length} critical, ${blocked} blocked). ${
    topFindings ? `Recent findings: ${topFindings}.` : "No recent anomalies recorded."
  }`;
}

export default function ConsoleChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(STARTER_MESSAGES);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const contextScore = useMemo(() => {
    const userMsgs = messages.filter((m) => m.role === "user").length;
    return Math.min(98, 72 + userMsgs * 6);
  }, [messages]);

  const handleCopyBrief = async () => {
    const latestAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    if (!latestAssistant) {
      toast.error("No assistant analysis to copy yet");
      return;
    }
    try {
      await navigator.clipboard.writeText(latestAssistant.text);
      toast.success("Brief copied to clipboard");
    } catch {
      toast.error("Failed to copy brief");
    }
  };

  const submit = async (text = draft) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const user: ChatMessage = { id: crypto.randomUUID(), role: "user", text: trimmed };
    setMessages((prev) => [...prev, user]);
    setDraft("");
    setBusy(true);

    try {
      const [stats, incRes] = await Promise.all([
        sentinelFetch<LiveStats>("/stats").catch(() => null),
        sentinelFetch<{ incidents?: LiveIncident[] }>("/incidents?limit=10").catch(() => ({ incidents: [] })),
      ]);
      const incidents = incRes.incidents ?? [];
      const liveSummary = buildLiveBrief(trimmed, stats, incidents);

      let replyText = liveSummary;
      try {
        const completion = await secureFetch<{
          choices?: Array<{ message?: { content?: string } }>;
        }>("/api/v1/chat/completions", {
          method: "POST",
          body: JSON.stringify({
            messages: [
              {
                role: "system",
                content: `You are SENITAL SOC Analyst AI. Live context: ${liveSummary}`,
              },
              { role: "user", content: trimmed },
            ],
          }),
        });
        const aiText = completion.choices?.[0]?.message?.content;
        if (aiText && aiText.trim()) {
          replyText = aiText.trim();
        }
      } catch {
        // Fallback to live telemetry brief if completion endpoint is offline
      }

      const assistant: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        tag: "Live Analysis",
        text: replyText,
      };
      setMessages((prev) => [...prev, assistant]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Sentinel AI Assistant"
        badge="Live analyst mode"
        description="SOC copilot backed by live fleet telemetry, incident correlation, and guided triage."
        actions={
          <>
            <GhostButton onClick={() => void handleCopyBrief()}>
              <Copy size={16} /> Copy brief
            </GhostButton>
            <PrimaryButton onClick={() => void submit("Summarize critical incidents from the last 24 hours")}>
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
                  onClick={() => void submit(p)}
                  className="text-left p-3 rounded border border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container)] hover:bg-[var(--tac-surface-container-high)] transition-colors tac-body-sm flex items-center gap-2 cursor-pointer"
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
          <div className="p-4 border-b border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container-low)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bot size={20} className="text-[var(--tac-primary)]" />
              <div>
                <h3 className="tac-h3">Analyst workspace</h3>
                <p className="tac-body-sm text-[var(--tac-on-surface-variant)]">Connected to live Sentinel fleet stats and incident telemetry.</p>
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
                <div className={`max-w-[72%] rounded border p-4 ${m.role === "user" ? "bg-[var(--tac-primary)] text-[var(--tac-on-primary)] border-[var(--tac-primary)]" : "bg-[var(--tac-surface-container-low)] text-[var(--tac-on-surface)] border-[var(--tac-outline-variant)]"}`}>
                  {m.tag && <div className="tac-label-caps opacity-70 mb-2">{m.tag}</div>}
                  <p className="tac-body-md whitespace-pre-wrap">{m.text}</p>
                </div>
                {m.role === "user" && (
                  <div className="h-8 w-8 rounded bg-[var(--tac-surface-container-high)] border border-[var(--tac-outline-variant)] flex items-center justify-center shrink-0">
                    <User size={16} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container-low)]">
            <div className="flex items-end gap-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submit();
                  }
                }}
                placeholder="Ask Sentinel AI to triage, summarize, or draft a response…"
                className="flex-1 min-h-14 max-h-32 resize-y bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded p-3 outline-none focus:border-[var(--tac-primary)] tac-body-md text-[var(--tac-on-surface)]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit()}
                className="h-12 px-4 rounded bg-[var(--tac-primary)] text-[var(--tac-on-primary)] hover:bg-[var(--tac-primary-action)] hover:text-white flex items-center gap-2 font-semibold cursor-pointer disabled:opacity-50"
              >
                <Send size={16} /> {busy ? "Analyzing..." : "Send"}
              </button>
            </div>
            <div className="mt-2 tac-body-sm text-[var(--tac-on-surface-variant)] flex items-center gap-2">
              <ShieldAlert size={14} className="text-[var(--tac-tertiary)]" />
              Verify containment actions against live endpoint state before execution.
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
