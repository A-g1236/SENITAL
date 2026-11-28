"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Download, FileText, FileSpreadsheet, ShieldCheck, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "../components";
import { getApiBaseUrl } from "@/lib/api";

export default function SentinelReportsView() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [recentDownloads, setRecentDownloads] = useState<{ filename: string; at: string }[]>([]);

  const downloadReport = async (path: string, filename: string) => {
    setDownloading(filename);
    try {
      const baseUrl = getApiBaseUrl();
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch(`${baseUrl}${path}`, {
        credentials: "include",
        headers,
      });

      if (!res.ok) throw new Error(`Failed to download (${res.status})`);

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
      setRecentDownloads((prev) => [{ filename, at: new Date().toLocaleTimeString() }, ...prev.slice(0, 9)]);
      toast.success("Report downloaded successfully");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDownloading(null);
    }
  };

  const reports = [
    {
      id: "weekly-summary",
      title: "Weekly Security Summary",
      description: "Comprehensive PDF report of endpoint activity, Shadow AI blocks, and DLP enforcement.",
      icon: <FileText className="w-6 h-6" />,
      type: "PDF",
      url: "/api/sentinel/v1/reports/weekly-summary.pdf",
      filename: "sentinel-weekly-summary.pdf",
      color: "bg-blue-500",
    },
    {
      id: "incident-export",
      title: "Incident Data Export",
      description: "Raw CSV export of all recorded security incidents, risk scores, endpoints, and blocks.",
      icon: <FileSpreadsheet className="w-6 h-6" />,
      type: "CSV",
      url: "/api/sentinel/v1/reports/incidents.csv",
      filename: "sentinel-incidents.csv",
      color: "bg-emerald-500",
    },
    {
      id: "compliance-report",
      title: "SOC 2 / ISO 27001 Assurance",
      description: "Executive PDF report verifying endpoint controls and active Shadow AI / DLP policies.",
      icon: <ShieldCheck className="w-6 h-6" />,
      type: "PDF",
      url: "/api/sentinel/v1/reports/compliance.pdf",
      filename: "sentinel-compliance.pdf",
      color: "bg-purple-500",
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl p-6 text-white shadow-lg">
        <h2 className="text-xl font-bold mb-2">Reports &amp; Compliance Exports</h2>
        <p className="text-sm text-slate-300 max-w-2xl">
          Generate and download executive summaries, incident CSV exports, and compliance assurance PDFs directly from live endpoint and DLP telemetry.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {reports.map((report) => (
          <div key={report.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:shadow-lg transition-shadow flex flex-col">
            <div className={`h-1.5 w-full ${report.color}`} />
            <div className="p-5 flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div className={`p-2 rounded-lg bg-slate-50 dark:bg-slate-800 ${report.color.replace("bg-", "text-")}`}>
                  {report.icon}
                </div>
                <span className="text-[10px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded uppercase tracking-wider">
                  {report.type}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">{report.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 flex-1">{report.description}</p>

              <button
                onClick={() => downloadReport(report.url, report.filename)}
                disabled={downloading === report.filename}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {downloading === report.filename ? (
                  <Clock className="w-4 h-4 animate-spin text-slate-400" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {downloading === report.filename ? "Generating..." : "Download Report"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Panel title="Recent Report Exports" icon={<Clock className="w-3.5 h-3.5" />}>
        {recentDownloads.length === 0 ? (
          <div className="py-8 text-center flex flex-col items-center">
            <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-3">
              <CheckCircle2 className="w-6 h-6 text-slate-300" />
            </div>
            <h4 className="text-sm font-bold text-slate-700">No exports this session</h4>
            <p className="text-xs text-slate-500 mt-1">Downloaded PDF and CSV reports are also recorded in the server audit log.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentDownloads.map((d, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-slate-700">{d.filename}</span>
                <span className="text-slate-400">{d.at}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </motion.div>
  );
}
