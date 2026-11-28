"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, LifeBuoy, MessageSquare, PhoneCall, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";

import { secureFetch } from "@/lib/api";
import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";

interface SupportTicket {
  id: string;
  subject: string;
  channel: string;
  priority: string;
  status?: string;
  createdAt?: string;
}

const CHANNELS = [
  { title: "Priority SOC support", detail: "15-minute response for critical production incidents.", icon: PhoneCall },
  { title: "Implementation office hours", detail: "Architecture, deployment, and policy tuning sessions.", icon: MessageSquare },
  { title: "Security review lane", detail: "Evidence pack prep for enterprise procurement and audit.", icon: ShieldCheck },
];

export default function SupportPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [channel, setChannel] = useState("Priority SOC support");
  const [priority, setPriority] = useState("P2");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = async () => {
    try {
      const data = await secureFetch<{ tickets?: SupportTicket[] } | SupportTicket[]>("/api/v1/support/tickets");
      setTickets(Array.isArray(data) ? data : (data.tickets ?? []));
    } catch {
      // Non-fatal if empty or unavailable
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadTickets();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const openCaseModal = (selectedChannel?: string) => {
    if (selectedChannel) setChannel(selectedChannel);
    setModalOpen(true);
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      await secureFetch("/api/v1/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          subject: subject.trim(),
          channel,
          priority,
          description: description.trim(),
        }),
      });
      toast.success("Support case opened");
      setModalOpen(false);
      setSubject("");
      setDescription("");
      await loadTickets();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit support case");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Support"
        description="Enterprise response paths for deployment, production issues, and compliance reviews."
        actions={
          <>
            <GhostButton onClick={() => router.push("/console/docs")}>
              <BookOpen size={16} /> Knowledge base
            </GhostButton>
            <PrimaryButton onClick={() => openCaseModal()}>
              <LifeBuoy size={16} /> Open case
            </PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CHANNELS.map(({ title, detail, icon: Icon }) => (
          <section key={title} className="tac-card-low p-5 flex flex-col justify-between">
            <div>
              <Icon size={22} className="text-[var(--tac-primary)] mb-4" />
              <h3 className="tac-h3">{title}</h3>
              <p className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-2">{detail}</p>
            </div>
            <button
              type="button"
              onClick={() => openCaseModal(title)}
              className="mt-4 px-3 py-1.5 rounded border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface)] hover:bg-[var(--tac-surface-container-high)] tac-body-sm self-start cursor-pointer"
            >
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

      <section className="tac-card overflow-hidden">
        <div className="p-4 border-b border-[var(--tac-outline-variant)] bg-[var(--tac-surface-container-low)] flex items-center justify-between">
          <h3 className="tac-h3">Recent support cases</h3>
          <span className="tac-body-sm text-[var(--tac-on-surface-variant)]">{tickets.length} total</span>
        </div>
        <div className="divide-y divide-[var(--tac-outline-variant)]/40">
          {tickets.length === 0 ? (
            <div className="p-6 text-center tac-body-sm text-[var(--tac-on-surface-variant)]">
              No support cases opened yet.
            </div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--tac-on-surface)] truncate">{t.subject}</div>
                  <div className="tac-body-sm text-[var(--tac-on-surface-variant)] mt-0.5">
                    {t.channel} · Priority {t.priority}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[var(--tac-surface-container-highest)] text-[var(--tac-on-surface-variant)] text-xs uppercase shrink-0">
                  {t.status || "open"}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleSubmitTicket}
            className="relative tac-card w-full max-w-md p-6 shadow-2xl space-y-4 bg-[var(--tac-surface)] border border-[var(--tac-outline-variant)] rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--tac-outline-variant)] pb-3">
              <h4 className="tac-h3 flex items-center gap-2">
                <LifeBuoy size={16} className="text-[var(--tac-primary)]" /> Open Support Case
              </h4>
              <button type="button" onClick={() => setModalOpen(false)} className="text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-on-surface)]">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block tac-label-caps mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block tac-label-caps mb-1">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c.title} value={c.title}>{c.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block tac-label-caps mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                  >
                    <option value="P1">P1 · Critical</option>
                    <option value="P2">P2 · High</option>
                    <option value="P3">P3 · Normal</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block tac-label-caps mb-1">Description</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include affected hostnames, policy IDs, or reproduction steps..."
                  className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--tac-outline-variant)]">
              <GhostButton onClick={() => setModalOpen(false)}>Cancel</GhostButton>
              <button
                type="submit"
                disabled={submitting}
                className="bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold px-4 py-2 rounded hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Case"}
              </button>
            </div>
          </form>
        </div>
      )}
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
