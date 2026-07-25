"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Download, FileText, FileSpreadsheet, ShieldCheck, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "../components";

export default function SentinelReportsView() {
  const [downloading, setDownloading] = useState<string | null>(null);

  const downloadReport = async (url: string, filename: string) => {
    setDownloading(filename);
    try {
      const auth = localStorage.getItem("auth");
      const token = auth ? JSON.parse(auth).token : "";
      
      const res = await fetch(url, {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      
      if (!res.ok) throw new Error(`Failed to download: ${res.statusText}`);
      
      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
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
      description: "A comprehensive PDF report of all endpoint activity, detected threats, and policy enforcement over the last 7 days.",
      icon: <FileText className="w-6 h-6" />,
      type: "PDF",
      url: "/api/reports/weekly-summary.pdf",
      filename: "sentinel-weekly-summary.pdf",
      color: "bg-blue-500",
    },
    {
      id: "incident-export",
      title: "Incident Data Export",
      description: "Raw CSV export of all recorded security incidents, including risk scores, targeted endpoints, and forensics data.",
      icon: <FileSpreadsheet className="w-6 h-6" />,
      type: "CSV",
      url: "/api/reports/incidents.csv",
      filename: "sentinel-incidents.csv",
      color: "bg-emerald-500",
    },
    {
      id: "compliance-report",
      title: "SOC2 Compliance Status",
      description: "Executive PDF report verifying endpoint compliance with ISO 27001 and SOC2 frameworks.",
      icon: <ShieldCheck className="w-6 h-6" />,
      type: "PDF",
      url: "/api/reports/compliance.pdf",
      filename: "sentinel-compliance.pdf",
      color: "bg-purple-500",
    }
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl p-6 text-white shadow-lg">
        <h2 className="text-xl font-bold mb-2">Reports & Analytics</h2>
        <p className="text-sm text-slate-300 max-w-2xl">
          Generate, schedule, and download executive summaries and compliance reports. All reports are generated using live telemetry data from your endpoint fleet.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-5">
        {reports.map((report) => (
          <div key={report.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-lg transition-shadow flex flex-col">
            <div className={`h-1.5 w-full ${report.color}`} />
            <div className="p-5 flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div className={`p-2 rounded-lg bg-slate-50 ${report.color.replace('bg-', 'text-')}`}>
                  {report.icon}
                </div>
                <span className="text-[10px] font-bold px-2 py-1 bg-slate-100 text-slate-500 rounded uppercase tracking-wider">
                  {report.type}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-800 mb-2">{report.title}</h3>
              <p className="text-xs text-slate-500 mb-6 flex-1">{report.description}</p>
              
              <button
                onClick={() => downloadReport(report.url, report.filename)}
                disabled={downloading === report.filename}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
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

      <Panel title="Recent Report Generations" icon={<Clock className="w-3.5 h-3.5" />}>
        <div className="py-8 text-center flex flex-col items-center">
          <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-3">
            <CheckCircle2 className="w-6 h-6 text-slate-300" />
          </div>
          <h4 className="text-sm font-bold text-slate-700">No recent generations</h4>
          <p className="text-xs text-slate-500 mt-1">Reports generated will appear here in the audit log.</p>
        </div>
      </Panel>
    </motion.div>
  );
}
