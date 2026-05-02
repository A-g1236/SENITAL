"use client";

import React from "react";
import { motion } from "framer-motion";
import { FileBarChart, Download, Calendar, Building2, Shield } from "lucide-react";
import { Panel } from "@/components/sentinel/Shared";
import { toast } from "sonner";

const REPORTS = [
  {
    id: "weekly-summary",
    title: "Weekly Security Summary",
    description: "Top users, incident trends, and policy effectiveness for the last 7 days.",
    icon: <Calendar className="w-4 h-4" />,
    cadence: "Weekly",
  },
  {
    id: "executive-monthly",
    title: "Executive Monthly",
    description: "C-level snapshot: blocked exfil attempts, ROI, and compliance posture.",
    icon: <Building2 className="w-4 h-4" />,
    cadence: "Monthly",
  },
  {
    id: "gdpr-audit",
    title: "GDPR Audit Report",
    description: "Complete data subject access trail with PII detection events.",
    icon: <Shield className="w-4 h-4" />,
    cadence: "On-demand",
  },
  {
    id: "hipaa-compliance",
    title: "HIPAA Compliance",
    description: "PHI handling audit log with access patterns and policy enforcement.",
    icon: <Shield className="w-4 h-4" />,
    cadence: "On-demand",
  },
  {
    id: "soc2-controls",
    title: "SOC2 Type II Controls",
    description: "Trust services criteria attestation: security, availability, confidentiality.",
    icon: <Shield className="w-4 h-4" />,
    cadence: "Quarterly",
  },
  {
    id: "user-risk",
    title: "User Risk Profile",
    description: "Per-user incident history, risk score progression, and remediation status.",
    icon: <FileBarChart className="w-4 h-4" />,
    cadence: "On-demand",
  },
];

export default function ReportsView() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-4"
    >
      <Panel
        title="Compliance & Security Reports"
        badge={`${REPORTS.length}`}
        icon={<FileBarChart className="w-3.5 h-3.5" />}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {REPORTS.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-600">
                    {r.icon}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-800">{r.title}</div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      {r.cadence}
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed mb-4">{r.description}</p>
              <button
                onClick={async () => {
                  if (r.id === "weekly-summary") {
                    try {
                      const res = await fetch("/api/v1/reports/weekly-summary.pdf", {
                        credentials: "include",
                      });
                      if (!res.ok) throw new Error(`Failed (${res.status})`);
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "sentinel-weekly-summary.pdf";
                      a.click();
                      URL.revokeObjectURL(url);
                      toast.success("Downloaded weekly summary PDF");
                    } catch (err) {
                      toast.error((err as Error).message);
                    }
                  } else {
                    toast.info(`${r.title}: scheduled (PDF will arrive via email)`);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-100"
              >
                <Download className="w-3.5 h-3.5" />
                {r.id === "weekly-summary" ? "Download PDF" : "Generate PDF"}
              </button>
            </div>
          ))}
        </div>
      </Panel>
    </motion.div>
  );
}
