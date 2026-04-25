"use client";

import React, { useState } from "react";
import { ShieldCheck, ShieldAlert, Cpu, Database, Flame } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const RULES = [
  { id: "ssn", name: "Social Security Numbers", category: "Personal", enabled: true },
  { id: "email", name: "Corporate Email Addresses", category: "Communication", enabled: true },
  { id: "cc", name: "Credit Card Info", category: "Financial", enabled: true },
  { id: "secret", name: "Project 'Alpha' Codenames", category: "Secret", enabled: false },
  { id: "code", name: "Proprietary Source Code", category: "Internal", enabled: true },
];

export default function PolicyBuilder() {
  const [rules, setRules] = useState(RULES);
  const [killSwitchActive, setKillSwitchActive] = useState(false);

  const toggleRule = (id: string) => {
    setRules(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  };

  return (
    <div className="space-y-6">
      
      {/* Panic Button Area */}
      <div className="p-6 bg-red-950/20 border border-red-500/20 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
            <div className="p-3 bg-red-500/20 text-red-500 rounded-xl">
                <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
                <h3 className="text-lg font-bold text-red-400">Emergency Protocol</h3>
                <p className="text-[10px] uppercase font-bold tracking-widest text-red-600">Manual Override Channel 01</p>
            </div>
        </div>
        <button 
           onClick={() => setKillSwitchActive(!killSwitchActive)}
           className={cn(
            "px-8 py-3 rounded-xl font-bold uppercase tracking-widest transition-all duration-300",
            killSwitchActive 
                ? "bg-red-500 text-white shadow-[0_0_30px_rgba(239,68,68,0.6)] animate-pulse" 
                : "bg-slate-800 text-slate-400 hover:bg-red-900/40 hover:text-red-500"
           )}
        >
            {killSwitchActive ? "STOPPED: All AI Traffic Blocked" : "GLOBAL KILL SWITCH"}
        </button>
      </div>

      {/* Rules Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold uppercase tracking-tight text-indigo-400">
                <ShieldCheck className="w-5 h-5" />
                Active Protection Policies
            </div>
            <span className="text-[10px] text-slate-500 font-bold uppercase">NIST FIPS 203 Compliant</span>
        </div>
        
        <div className="p-4 space-y-2">
            {rules.map((r) => (
                <div key={r.id} className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl transition-all hover:bg-slate-900 group">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center border border-slate-800 group-hover:border-indigo-500/30 transition-all">
                             {r.category === "Personal" ? <Database className="w-5 h-5 text-indigo-400" /> : <Cpu className="w-5 h-5 text-emerald-400" />}
                        </div>
                        <div>
                            <div className="text-sm font-semibold">{r.name}</div>
                            <div className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">{r.category} Guard</div>
                        </div>
                    </div>
                    <button 
                        onClick={() => toggleRule(r.id)}
                        className={cn(
                            "w-12 h-6 rounded-full relative transition-all duration-300",
                            r.enabled ? "bg-emerald-600" : "bg-slate-800"
                        )}
                    >
                        <motion.div 
                            animate={{ x: r.enabled ? 24 : 2 }}
                            className="bg-white w-5 h-5 rounded-full absolute top-0.5 shadow-md"
                        />
                    </button>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
}
