"use client";
import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { 
  DollarSign, PieChart, BarChart3, TrendingUp, Users, 
  Building2, Server, History, ArrowUpRight, ArrowDownRight,
  Wallet, Receipt, CreditCard
} from "lucide-react";
import { Panel, StatCard, StatSkeleton, Skeleton, EmptyState } from "./components";
import { apiFetch } from "../../lib/shared-types";

interface MeteringRecord {
  id: string;
  timestamp: string;
  userId: string;
  department: string;
  model: string;
  totalTokens: number;
  costUsd: number;
}

interface CostData {
  totalSpend: number;
  byModel: Record<string, { tokens: number; cost: number; requests: number }>;
  byDepartment: Record<string, { tokens: number; cost: number; requests: number }>;
  byUser: Record<string, { tokens: number; cost: number; requests: number }>;
  recentRecords: MeteringRecord[];
}

export default function CostAnalyticsView() {
  const [data, setData] = useState<CostData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCost = async () => {
      try {
        const d = await apiFetch<CostData>("/api/v1/analytics/cost");
        setData(d);
      } catch (e) {
        console.error("Failed to fetch cost analytics", e);
      } finally {
        setLoading(false);
      }
    };
    fetchCost();
  }, []);

  if (loading) return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );

  if (!data) return <EmptyState icon={<Wallet className="w-10 h-10" />} title="No Cost Data" description="Start routing AI traffic to see detailed token spend analytics." />;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20">
      {/* Top Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard 
          icon={<DollarSign className="w-4 h-4" />} 
          label="Total Spend" 
          value={`$${data.totalSpend.toFixed(2)}`} 
          trend="Lifetime" 
          trendDir="neutral" 
          color="#10b981" 
        />
        <StatCard 
          icon={<CreditCard className="w-4 h-4" />} 
          label="Avg Request Cost" 
          value={`$${(data.totalSpend / Math.max(1, Object.values(data.byModel).reduce((a, b) => a + b.requests, 0))).toFixed(4)}`} 
          trend="Efficiency" 
          trendDir="neutral" 
          color="#3b82f6" 
        />
        <StatCard 
          icon={<Server className="w-4 h-4" />} 
          label="Active Models" 
          value={Object.keys(data.byModel).length.toString()} 
          trend="In usage" 
          trendDir="neutral" 
          color="#8b5cf6" 
        />
        <StatCard 
          icon={<Users className="w-4 h-4" />} 
          label="Consumers" 
          value={Object.keys(data.byUser).length.toString()} 
          trend="Unique users" 
          trendDir="neutral" 
          color="#f59e0b" 
        />
      </div>

      <div className="grid grid-cols-12 gap-4">
        {/* Spend by Model */}
        <div className="col-span-12 xl:col-span-7">
          <Panel title="Spend by Model" badge="TOKENS" icon={<BarChart3 className="w-3.5 h-3.5" />}>
            <div className="space-y-4">
              {Object.entries(data.byModel).map(([model, stats]) => (
                <div key={model} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-800 uppercase tracking-tighter shrink-0">{model}</span>
                    <span className="text-slate-400 font-mono tabular-nums">${stats.cost.toFixed(4)}</span>
                  </div>
                  <div className="relative h-2 bg-slate-50 rounded-full overflow-hidden border border-slate-200">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${(stats.cost / Math.max(0.0001, data.totalSpend)) * 100}%` }}
                      className="absolute inset-y-0 left-0 bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-slate-300">
                    <span>{stats.requests} requests</span>
                    <span>{stats.tokens.toLocaleString()} tokens</span>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        {/* Spend by Department */}
        <div className="col-span-12 xl:col-span-5">
          <Panel title="Department Distribution" badge="Spend" icon={<Building2 className="w-3.5 h-3.5" />}>
            <div className="divide-y divide-slate-200">
              {Object.entries(data.byDepartment).map(([dept, stats]) => (
                <div key={dept} className="py-2.5 flex items-center justify-between group cursor-default">
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">{dept || "General"}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">${stats.cost.toFixed(2)}</div>
                    <div className="text-[9px] font-mono text-slate-300">{((stats.cost / Math.max(0.01, data.totalSpend)) * 100).toFixed(1)}% share</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        {/* Recent Metering Logs */}
        <div className="col-span-12">
          <Panel title="Recent Metering Logs" badge="METERED" icon={<History className="w-3.5 h-3.5" />}>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Time</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">User</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Dept</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Model</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Tokens</th>
                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.recentRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 pr-4 text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">{new Date(r.timestamp).toLocaleTimeString()}</td>
                      <td className="py-3 pr-4 text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase leading-none">{r.userId}</td>
                      <td className="py-3 pr-4 text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-tighter">{r.department}</td>
                      <td className="py-3 pr-4 text-[11px] font-mono text-slate-600 dark:text-slate-300">{r.model}</td>
                      <td className="py-3 pr-4 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">{r.totalTokens.toLocaleString()}</td>
                      <td className="py-3 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 text-right tabular-nums">${r.costUsd.toFixed(5)}</td>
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
