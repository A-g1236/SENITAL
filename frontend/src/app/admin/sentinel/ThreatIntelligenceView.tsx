"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { ShieldAlert, Activity, Globe, Crosshair, AlertTriangle } from "lucide-react";
import { Panel, Skeleton } from "../components";
import { sentinelFetch } from "./api";

// Mock data generator for the threat intel feed since we don't have a live feed backend
function generateMockTimeSeriesData() {
  const data = [];
  const now = new Date();
  for (let i = 30; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    data.push({
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      malware: Math.floor(Math.random() * 50) + 10,
      phishing: Math.floor(Math.random() * 80) + 20,
      exploits: Math.floor(Math.random() * 30),
      total: 0
    });
  }
  data.forEach(d => { d.total = d.malware + d.phishing + d.exploits; });
  return data;
}

export default function ThreatIntelligenceView() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate network delay for threat feed
    const timer = setTimeout(() => {
      setData(generateMockTimeSeriesData());
      setLoading(false);
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900/50 dark:to-slate-800/50 rounded-xl p-6 border border-slate-200 dark:border-border shadow-sm dark:shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl" />
        
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <Globe className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">Global Threat Intelligence</h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-300 max-w-2xl mb-6">
            Live telemetry and predictive analytics for emerging security threats across the fleet.
          </p>
          
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 dark:text-muted-foreground mb-1">Threat Level</div>
              <div className="text-2xl font-bold text-amber-500 dark:text-amber-400">ELEVATED</div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 dark:text-muted-foreground mb-1">Active Campaigns</div>
              <div className="text-2xl font-bold text-slate-800 dark:text-white">14</div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 dark:text-muted-foreground mb-1">Blocked IPs</div>
              <div className="text-2xl font-bold tabular-nums text-slate-800 dark:text-white">4,291</div>
            </div>
            <div className="bg-white dark:bg-card rounded-lg p-4 border border-slate-200 dark:border-border shadow-sm">
              <div className="text-[10px] uppercase font-bold text-slate-400 dark:text-muted-foreground mb-1">Zero-Day Signatures</div>
              <div className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">+12</div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-2 gap-6">
        
        <Panel title="30-Day Threat Volume" icon={<Activity className="w-3.5 h-3.5" />}>
          {loading ? (
            <div className="h-64 flex items-center justify-center">
              <Skeleton className="w-full h-full rounded-lg" />
            </div>
          ) : (
            <div className="h-64 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                  <defs>
                    <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--card)', color: 'var(--foreground)', fontSize: '12px' }}
                    itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                  />
                  <Area type="monotone" dataKey="total" stroke="#ef4444" fillOpacity={1} fill="url(#colorTotal)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Attack Vector Distribution" icon={<Crosshair className="w-3.5 h-3.5" />}>
          {loading ? (
            <div className="h-64 flex items-center justify-center">
              <Skeleton className="w-full h-full rounded-lg" />
            </div>
          ) : (
            <div className="h-64 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.slice(-7)}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--card)', color: 'var(--foreground)', fontSize: '12px' }}
                    cursor={{ fill: 'var(--muted)' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Bar dataKey="phishing" stackId="a" fill="#3b82f6" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="malware" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="exploits" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

      </div>

      <Panel title="Live IoC Feed (Indicators of Compromise)" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
        <div className="divide-y divide-slate-100 dark:divide-border">
          {[
            { type: "IP Address", value: "185.153.196.22", source: "CISA", confidence: "High", time: "10 min ago" },
            { type: "File Hash", value: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", source: "VirusTotal", confidence: "Critical", time: "25 min ago" },
            { type: "Domain", value: "secure-auth-update.net", source: "Internal Sandbox", confidence: "High", time: "1 hour ago" },
            { type: "Registry Key", value: "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\\Updater", source: "CrowdStrike", confidence: "Medium", time: "3 hours ago" },
          ].map((ioc, i) => (
            <div key={i} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${ioc.confidence === 'Critical' ? 'bg-rose-500' : ioc.confidence === 'High' ? 'bg-amber-500' : 'bg-blue-500'}`} />
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-foreground font-mono">{ioc.value}</div>
                  <div className="text-[10px] text-slate-500 dark:text-muted-foreground">{ioc.type} · Source: {ioc.source}</div>
                </div>
              </div>
              <div className="text-right">
                <div className={`text-[10px] font-bold uppercase ${ioc.confidence === 'Critical' ? 'text-rose-500' : ioc.confidence === 'High' ? 'text-amber-500' : 'text-blue-500'}`}>
                  {ioc.confidence} Confidence
                </div>
                <div className="text-[10px] text-slate-400 dark:text-muted-foreground">{ioc.time}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </motion.div>
  );
}
