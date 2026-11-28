"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { ShieldOff, ShieldCheck, Globe, Cpu, AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Panel, Skeleton, EmptyState } from "../components";
import { sentinelFetch } from "./api";
import { cn } from "@/lib/utils";

interface ShadowAIAppItem {
  id: string;
  name: string;
  category: string;
  domains: string[];
  processNames: string[];
  riskLevel: "critical" | "high" | "medium" | "low" | string;
  blocked: boolean;
  detections: number;
  lastDetectedAt: string | null;
}

export default function ShadowAIBlockerView() {
  const [apps, setApps] = useState<ShadowAIAppItem[]>([]);
  const [blockedDomains, setBlockedDomains] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await sentinelFetch<{
        apps: ShadowAIAppItem[];
        blockedDomains: string[];
      }>("/shadow-ai/catalog");
      setApps(data.apps || []);
      setBlockedDomains(data.blockedDomains || []);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(id);
  }, [load]);

  const toggleApp = async (app: ShadowAIAppItem) => {
    setTogglingId(app.id);
    try {
      const res = await sentinelFetch<{ app: ShadowAIAppItem }>("/shadow-ai/toggle", {
        method: "POST",
        body: JSON.stringify({ id: app.id, blocked: !app.blocked }),
      });
      setApps((prev) => prev.map((a) => (a.id === app.id ? res.app : a)));
      toast.success(`${app.name} ${res.app.blocked ? "blocked across endpoints" : "allowed"}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTogglingId(null);
    }
  };

  const blockedCount = apps.filter((a) => a.blocked).length;
  const totalDetections = apps.reduce((sum, a) => sum + (a.detections || 0), 0);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <ShieldOff className="w-5 h-5 text-rose-400" />
            <h2 className="text-lg font-bold">Shadow AI Blocker &amp; Endpoint Enforcement</h2>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            Toggling an AI service updates the signed endpoint policy bundle. Connected Sentinel endpoint clients automatically sinkhole blocked domains and monitor or terminate disallowed AI desktop apps.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-lg bg-white/10 border border-white/15 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Blocked Services</div>
            <div className="text-xl font-bold tabular-nums">{blockedCount} / {apps.length}</div>
          </div>
          <div className="px-4 py-2.5 rounded-lg bg-white/10 border border-white/15 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Enforced Domains</div>
            <div className="text-xl font-bold tabular-nums">{blockedDomains.length}</div>
          </div>
          <div className="px-4 py-2.5 rounded-lg bg-rose-500/20 border border-rose-400/30 text-center">
            <div className="text-[10px] uppercase tracking-wider text-rose-200 font-bold">Detections</div>
            <div className="text-xl font-bold tabular-nums">{totalDetections}</div>
          </div>
        </div>
      </div>

      <Panel
        title="Shadow AI Service & App Catalog"
        badge={`${apps.length} services`}
        icon={<Globe className="w-3.5 h-3.5" />}
      >
        <div className="flex justify-end mb-3">
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" /> Sync Status
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : apps.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6" />}
            title="No Shadow AI entries configured"
            description="Add Shadow AI domains in Detection Policies to enforce endpoint blocking."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {apps.map((app) => (
              <div
                key={app.id}
                className={cn(
                  "rounded-xl border p-4 transition-all flex items-start justify-between gap-4",
                  app.blocked
                    ? "bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                )}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{app.name}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {app.category}
                    </span>
                    <span
                      className={cn(
                        "text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border",
                        app.riskLevel === "critical"
                          ? "bg-rose-100 text-rose-700 border-rose-200"
                          : app.riskLevel === "high"
                          ? "bg-amber-100 text-amber-700 border-amber-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      )}
                    >
                      {app.riskLevel} risk
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {app.domains.map((d) => (
                      <code key={d} className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                        {d}
                      </code>
                    ))}
                  </div>
                  {app.processNames.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                      <Cpu className="w-3 h-3" />
                      <span>Desktop apps: {app.processNames.join(", ")}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-[10px] text-slate-400 pt-1">
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-500" />
                      {app.detections} detections
                    </span>
                    {app.lastDetectedAt && (
                      <span>Last seen: {new Date(app.lastDetectedAt).toLocaleString()}</span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => toggleApp(app)}
                  disabled={togglingId === app.id}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider shrink-0 transition-colors cursor-pointer disabled:opacity-50",
                    app.blocked
                      ? "bg-rose-600 text-white hover:bg-rose-500"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                  )}
                >
                  {togglingId === app.id ? "Updating..." : app.blocked ? "Blocked" : "Allowed"}
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </motion.div>
  );
}
