"use client";
import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { 
  ShieldCheck, AlertTriangle, FileText, BarChart,
  Scale, HardHat, Fingerprint, Receipt, Info,
  TrendingDown, Globe, HeartPulse, Building2, Landmark, CreditCard
} from "lucide-react";
import { Panel, StatCard, StatSkeleton, Skeleton, EmptyState } from "./components";
import { apiFetch } from "../../lib/shared-types";

interface ComplianceData {
  summary: {
    totalScans: number;
    totalPiiIntercepted: number;
    uniqueEntityTypes: number;
    jailbreakAttemptsBlocked: number;
    highRiskViolations: number;
    estimatedTotalSavings: number;
    formattedSavings: string;
  };
  savingsByRegulation: Record<string, {
    label: string;
    estimatedSavings: number;
    formatted: string;
  }>;
  entityBreakdown: Array<{
    entityType: string;
    interceptCount: number;
    estimatedSavings: Record<string, number>;
  }>;
  riskScore: {
    score: number;
    grade: string;
    label: string;
  };
}

export default function ComplianceView() {
  const [data, setData] = useState<ComplianceData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCompliance = async () => {
      try {
        const d = await apiFetch<ComplianceData>("/api/v1/analytics/compliance");
        setData(d);
      } catch (e) {
        console.error("Failed to fetch compliance analytics", e);
      } finally {
        setLoading(false);
      }
    };
    fetchCompliance();
  }, []);

  if (loading) return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)}
      </div>
      <Skeleton className="h-[400px] w-full rounded-xl" />
    </div>
  );

  if (!data) return <EmptyState icon={<Scale className="w-10 h-10" />} title="No Compliance Data" description="Compliance metrics are calculated as PII is intercepted and redacted." />;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20">
      {/* Top Banner - Risk Grade */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-6 p-6 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl relative overflow-hidden shadow-sm">
        <div className="absolute top-0 right-0 p-12 opacity-10 pointer-events-none">
          <ShieldCheck className="w-48 h-48 rotate-12 text-emerald-300 dark:text-emerald-700" />
        </div>
        
        <div className="flex items-center justify-center w-24 h-24 rounded-2xl bg-emerald-600 text-white text-4xl font-black shadow-lg shadow-emerald-500/20 shrink-0">
          {data.riskScore?.grade ?? "A"}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest mb-1 flex items-center gap-2">
            <Landmark className="w-3 h-3" /> Governance Grade · {data.riskScore?.score ?? 95}/100
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-1">{data.riskScore?.label ?? "Strong DLP Posture"}</h2>
          <p className="text-[12px] text-slate-600 dark:text-slate-300 max-w-md">Your gateway has successfully mitigated {data.summary.totalPiiIntercepted} potential PII leaks, reducing your estimated regulatory fine exposure by {data.summary.formattedSavings}.</p>
        </div>
        
        <div className="text-left sm:text-right shrink-0">
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">Total Intercepts</div>
          <div className="text-3xl font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">{data.summary.totalPiiIntercepted}</div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <StatCard 
          icon={<Globe className="w-4 h-4" />} 
          label="Estimated Fine Savings" 
          value={data.summary.formattedSavings} 
          trend="Projected ROI" 
          trendDir="up" 
          color="#10b981" 
        />
        <StatCard 
          icon={<AlertTriangle className="w-4 h-4" />} 
          label="Jailbreaks Blocked" 
          value={data.summary.jailbreakAttemptsBlocked.toString()} 
          trend="Policy Enforcement" 
          trendDir="up" 
          color="#ef4444" 
        />
        <StatCard 
          icon={<FileText className="w-4 h-4" />} 
          label="Total Interceptions" 
          value={data.summary.totalPiiIntercepted.toString()} 
          trend="PII Cleansed" 
          trendDir="up" 
          color="#3b82f6" 
        />
        <StatCard 
          icon={<Receipt className="w-4 h-4" />} 
          label="Unique Categories" 
          value={data.summary.uniqueEntityTypes.toString()} 
          trend="Threat Vector Range" 
          trendDir="neutral" 
          color="#f59e0b" 
        />
      </div>

      <div className="grid grid-cols-12 gap-4">
        {/* Savings by Regulation */}
        <div className="col-span-12 lg:col-span-5">
          <Panel title="Regulatory Exposure Mitigation" badge="Savings" icon={<Landmark className="w-3.5 h-3.5" />}>
            <div className="space-y-4 py-2">
              {Object.entries(data.savingsByRegulation).map(([key, reg]) => (
                <div key={key} className="p-4 bg-slate-50 border border-slate-100 rounded-xl hover:bg-white hover:shadow-sm transition-all group">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "p-2 rounded-lg",
                        key === "gdpr" ? "bg-blue-50 text-blue-600" :
                        key === "hipaa" ? "bg-emerald-50 text-emerald-600" :
                        key === "pci_dss" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"
                      )}>
                        {key === "gdpr" ? <Globe className="w-4 h-4" /> :
                         key === "hipaa" ? <HeartPulse className="w-4 h-4" /> :
                         key === "pci_dss" ? <CreditCard className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                      </div>
                      <span className="text-[12px] font-bold text-slate-700">{reg.label}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-[14px] font-mono font-bold text-slate-900 tabular-nums">{reg.formatted}</div>
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">SAVED EXPOSURE</div>
                    </div>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${(reg.estimatedSavings / Math.max(1, data.summary.estimatedTotalSavings)) * 100}%` }}
                      className={cn(
                        "h-full",
                        key === "gdpr" ? "bg-blue-500" :
                        key === "hipaa" ? "bg-emerald-500" :
                        key === "pci_dss" ? "bg-rose-500" : "bg-amber-500"
                      )}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        {/* Entity Breakdown */}
        <div className="col-span-12 lg:col-span-7">
          <Panel title="Sensitive Entity Distribution" badge="FORENSICS" icon={<Fingerprint className="w-3.5 h-3.5" />}>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                   <tr className="border-b border-slate-100">
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Entity Type</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Count</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Potential Fine Saving</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(data.entityBreakdown ?? []).length === 0 ? (
                    <tr><td colSpan={3} className="py-8 text-center text-xs text-slate-400">No sensitive entities intercepted yet.</td></tr>
                  ) : (data.entityBreakdown ?? []).map((e) => (
                    <tr key={e.entityType} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-1">
                        <div className="flex items-center gap-2">
                           <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                           <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase leading-none">{(e.entityType || "PII").replace("REDACTED_", "")}</span>
                        </div>
                      </td>
                      <td className="py-3 text-center text-[11px] font-mono font-bold text-slate-500 dark:text-slate-300 tabular-nums">{e.interceptCount ?? 0}</td>
                      <td className="py-3 text-right">
                        <div className="text-[12px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">${Object.values(e.estimatedSavings || {}).reduce((a,b)=>a+b, 0).toLocaleString()}</div>
                        <div className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter">COMBINED RISK SAVED</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>
    </motion.div>
  );
}
