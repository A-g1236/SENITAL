"use client";

import React from "react";
import { ShieldAlert, Zap, TrendingUp, DollarSign } from "lucide-react";
import { motion } from "framer-motion";

const STATS = [
  { label: "Leaks Prevented", value: "1,429", trend: "+12.4%", icon: ShieldAlert, color: "text-emerald-400" },
  { label: "Avg Redaction Latency", value: "18.4ms", trend: "-2ms", icon: Zap, color: "text-amber-400" },
  { label: "Active Connections", value: "42", trend: "Normal", icon: TrendingUp, color: "text-indigo-400" },
  { label: "Est. Savings (DLP)", value: "$4.1k", trend: "+$240", icon: DollarSign, color: "text-emerald-500" },
];

export default function StatsGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {STATS.map((s, i) => (
        <motion.div
          key={s.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
          className="p-5 bg-slate-900 border border-slate-800 rounded-2xl hover:border-indigo-500/30 transition-all group"
        >
          <div className="flex items-center justify-between mb-4">
            <div className={`p-2 rounded-lg bg-slate-950 border border-slate-800 ${s.color} group-hover:shadow-[0_0_10px_currentColor] transition-all duration-300`}>
              <s.icon className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{s.trend}</span>
          </div>
          <div className="text-2xl font-bold tracking-tight mb-0.5">{s.value}</div>
          <div className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest">{s.label}</div>
        </motion.div>
      ))}
    </div>
  );
}
