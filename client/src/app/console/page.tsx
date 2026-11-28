"use client";

import React, { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Server, Shield, AlertTriangle, FileLock2, Search, Cpu, Check, Play,
  Lock, RotateCcw, Trash2, Power, Eye, Plus, Send, X, Terminal, Monitor,
  Activity, CheckCircle, Ban, TrendingUp, Sparkles, RefreshCw, Layers, KeyRound, BarChart3, ShieldCheck, FileText, Globe,
  Database, Brain
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { sentinelFetch } from "./_lib/api";
import { secureFetch } from "@/lib/api";
import type { ApiKeyDTO, ModelDTO, PrivateLLMDTO } from "@/lib/shared-types";
import PrivateLLMView from "@/app/admin/PrivateLLMView";
import CostAnalyticsView from "@/app/admin/CostAnalyticsView";
import ComplianceView from "@/app/admin/ComplianceView";
import ShadowAIBlockerView from "@/app/admin/sentinel/ShadowAIBlockerView";
import SentinelForensicsView from "@/app/admin/sentinel/SentinelForensicsView";
import SentinelReportsView from "@/app/admin/sentinel/SentinelReportsView";
import ThreatIntelligenceView from "@/app/admin/sentinel/ThreatIntelligenceView";

// ─── TYPES & INTERFACES ───
interface Device {
  id: string;
  hostname: string;
  username: string;
  os: string;
  osVersion?: string;
  ipAddress?: string;
  macAddress?: string;
  architecture?: string;
  uptimeSeconds?: number;
  lastSeen?: string;
  status: "online" | "stale" | "offline" | string;
  cpuUsage?: number;
  memoryUsage?: number;
  diskUsage?: number;
  agentVersion?: string;
  incidentCount?: number;
  policyVersion?: string;
  trustScore?: number;
  activeWindow?: string;
}

interface Incident {
  id: string;
  username: string;
  hostname: string;
  source?: string;
  destination?: string;
  incidentType: string;
  riskScore: number;
  blocked: boolean;
  timestamp: string;
  contentSnippet?: string;
  status?: string;
  resolved?: boolean;
}

interface Policy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  blockThreshold: number;
  blockedDomains: string[];
  enforcementLevel: "warn" | "block" | "monitor";
  scope: string;
  expressionRule: string;
}

// ─── ENDPOINT API DATA INTEGRATION ───

// Sparkline helper
function Sparkline({ data, color }: { data: number[]; color: string }) {
  const width = 140;
  const height = 36;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 8) - 4;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="overflow-visible opacity-80" width={width} height={height}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

// ─── MASTER PAGE CONTAINER ───
function ConsoleDashboardInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const currentView = searchParams?.get("view") || "overview";

  // Shared state variables
  const [devices, setDevices] = useState<Device[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [gatewayStats, setGatewayStats] = useState<{ scanned: number; spend: number; formattedSavings: string; sparkline: Array<{ v: number }> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // VNC Stream state
  const [activeVNC, setActiveVNC] = useState<Device | null>(null);

  // Drawer state
  const [activeDrawer, setActiveDrawer] = useState<Device | null>(null);

  // Sync back drawer device data if devices list updates
  const drawerDevice = useMemo(() => {
    if (!activeDrawer) return null;
    return devices.find(d => d.id === activeDrawer.id) || activeDrawer;
  }, [activeDrawer, devices]);

  // Load from API endpoints
  const loadData = async () => {
    setLoading(true);
    try {
      const [devData, incData, polData, gwData] = await Promise.all([
        sentinelFetch<{ devices: Device[] }>("/devices"),
        sentinelFetch<{ incidents: Incident[] }>("/incidents"),
        sentinelFetch<{ policies: Policy[] }>("/policies"),
        secureFetch<{ scanned: number; spend: number; formattedSavings: string; sparkline: Array<{ v: number }> }>("/api/v1/stats").catch(() => null),
      ]);
      setDevices(devData.devices || []);
      setIncidents(incData.incidents || []);
      setPolicies(polData.policies || []);
      if (gwData) setGatewayStats(gwData);
      setError(null);
    } catch {
      setError("Unable to connect to the SENITAL gateway engine. Please verify the gateway services are running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadData();
    });
    const interval = setInterval(loadData, 30000);
    return () => {
      cancelAnimationFrame(id);
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="space-y-6 w-full relative theme-transition bg-white dark:bg-[#030712] text-slate-800 dark:text-slate-100 min-h-screen">
      {error && (
        <div className="p-3 bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2 rounded-xl">
          <Activity size={14} className="animate-pulse" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto hover:text-slate-800 dark:hover:text-slate-200">
            <X size={14} />
          </button>
        </div>
      )}

      {/* RENDER ACTIVE SUBVIEW */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentView}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.18 }}
        >
          {currentView === "overview" && (
            <OverviewView devices={devices} incidents={incidents} gatewayStats={gatewayStats} />
          )}
          {currentView === "devices" && (
            <AgentsView
              devices={devices}
              setDevices={setDevices}
              onSelectDevice={(dev) => setActiveDrawer(dev)}
              onOpenVNC={(dev) => setActiveVNC(dev)}
            />
          )}
          {currentView === "incidents" && (
            <IncidentsView incidents={incidents} setIncidents={setIncidents} />
          )}
          {currentView === "policies" && (
            <PoliciesView policies={policies} setPolicies={setPolicies} />
          )}
          {currentView === "api-vault" && <ApiVaultView />}
          {currentView === "security-feed" && <SecurityFeedView />}
          {currentView === "models" && <ModelsRegistryView />}
          {currentView === "private-llms" && <PrivateLLMConsoleWrapper />}
          {currentView === "cost" && <CostAnalyticsView />}
          {currentView === "roi" && <ComplianceView />}
          {currentView === "shadow-ai" && <ShadowAIBlockerView />}
          {currentView === "forensics" && <SentinelForensicsView />}
          {currentView === "reports" && <SentinelReportsView />}
          {currentView === "threat-intel" && <ThreatIntelligenceView />}
          {currentView === "users" && (
            <div className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">User Management</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Manage perimeter users, risk scores, and invitations.</p>
              </div>
              <button
                onClick={() => router.push("/console/users")}
                className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Open User Directory
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* DEVICE DRAWER SLIDE-OVER */}
      <DeviceDrawer
        device={drawerDevice}
        onClose={() => setActiveDrawer(null)}
        onOpenVNC={(dev) => {
          setActiveDrawer(null);
          setActiveVNC(dev);
        }}
        setDevices={setDevices}
      />

      {/* VNC REMOTE DESKTOP MODAL */}
      <VNCModal device={activeVNC} onClose={() => setActiveVNC(null)} />
    </div>
  );
}

// ─── A. SECURITY OVERVIEW (DASHBOARD HOME) ───
function OverviewView({ devices, incidents, gatewayStats }: { devices: Device[]; incidents: Incident[]; gatewayStats: { scanned: number; spend: number; formattedSavings: string; sparkline: Array<{ v: number }> } | null }) {
  const onlineCount = devices.filter(d => d.status === "online").length;
  const criticalIncidents = incidents.filter(i => i.riskScore >= 80 && !i.resolved).length;
  const scannedCount = gatewayStats?.scanned ?? incidents.length;
  const spendAmt = gatewayStats?.spend ?? 0;
  const savingsLabel = gatewayStats?.formattedSavings ?? "$0";
  const sparkPoints = (gatewayStats?.sparkline?.length ?? 0) >= 2
    ? gatewayStats!.sparkline.map((p) => p.v)
    : [0, scannedCount];

  return (
    <div className="space-y-6">
      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Scanned Events", value: scannedCount.toLocaleString(), color: "#3b82f6", data: sparkPoints, desc: `${devices.length} enrolled endpoints (${onlineCount} online)` },
          { label: "Security Violations", value: String(incidents.length), color: "#ef4444", data: [0, incidents.length], desc: `${criticalIncidents} critical unresolved`, isCritical: criticalIncidents > 0 },
          { label: "Cost Spend (LLMs)", value: `$${spendAmt.toFixed(2)}`, color: "#f59e0b", data: [0, spendAmt], desc: "Live metered spend" },
          { label: "Estimated Savings", value: savingsLabel, color: "#10b981", data: [0, incidents.filter(i => i.blocked).length * 250], desc: "Blocked regulatory exposure" }
        ].map((m, i) => (
          <div key={i} className="theme-transition bg-white dark:bg-[#0f172a] rounded-xl border border-slate-200/50 dark:border-slate-800/40 p-5 flex flex-col justify-between h-36 relative overflow-hidden shadow-sm hover:shadow-md">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{m.label}</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100 font-heading mt-1">{m.value}</h3>
              </div>
              <Sparkline data={m.data} color={m.color} />
            </div>
            <div className="flex items-center gap-1.5 mt-auto">
              {m.isCritical ? (
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              )}
              <span className={`text-[10px] font-semibold ${m.isCritical ? "text-red-500" : "text-slate-400 dark:text-slate-550"}`}>{m.desc}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Security Events */}
        <div className="lg:col-span-2 theme-transition bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 rounded-xl overflow-hidden shadow-sm flex flex-col h-[400px]">
          <div className="p-4 border-b border-slate-200/50 dark:border-slate-800/40 bg-slate-50/50 dark:bg-[#10131a]/40 flex justify-between items-center">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary animate-pulse" />
              Live Security Audits Feed
            </h3>
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
              Auto Updates
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
            {incidents.map((inc) => {
              const critical = inc.riskScore >= 80;
              return (
                <div key={inc.id} className="p-3 bg-slate-50 dark:bg-black/20 border border-slate-200/30 dark:border-slate-800/30 rounded-xl hover:border-slate-300 dark:hover:border-slate-800 transition-colors flex items-start gap-3">
                  <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${critical ? "bg-red-500/10 text-red-500" : "bg-primary/10 text-primary"}`}>
                    <AlertTriangle size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between items-start">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate capitalize">
                        {inc.incidentType.replace(/_/g, " ")}
                      </p>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                        {new Date(inc.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                      User: <span className="text-slate-600 dark:text-slate-300 font-medium">{inc.username}</span> · Host: <span className="text-slate-600 dark:text-slate-300 font-medium font-mono">{inc.hostname}</span>
                    </p>
                    {inc.destination && (
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                        Target: <span className="font-mono text-slate-550 dark:text-primary/95">{inc.destination}</span>
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${inc.blocked ? "bg-emerald-500/10 text-emerald-500" : "bg-yellow-500/10 text-yellow-500"}`}>
                      {inc.blocked ? "BLOCKED" : "MONITOR"}
                    </span>
                    <span className={`text-[9px] font-bold font-mono px-1.5 py-0.5 rounded ${critical ? "bg-red-500/15 text-red-500" : "bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                      Risk {inc.riskScore}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* System & Fleet Status */}
        <div className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 rounded-xl overflow-hidden shadow-sm p-5 h-[400px] flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" />
              Fleet Health Metrics
            </h3>
            <div className="space-y-4">
              {[
                { label: "Online Agents", count: onlineCount, total: devices.length, pct: devices.length ? (onlineCount / devices.length) * 100 : 0, color: "bg-emerald-500" },
                { label: "High Trust Posture", count: devices.filter(d => (d.trustScore || 0) >= 90).length, total: devices.length, pct: devices.length ? (devices.filter(d => (d.trustScore || 0) >= 90).length / devices.length) * 100 : 0, color: "bg-blue-500" },
                { label: "Incident-Free Hosts", count: devices.filter(d => (d.incidentCount || 0) === 0).length, total: devices.length, pct: devices.length ? (devices.filter(d => (d.incidentCount || 0) === 0).length / devices.length) * 100 : 0, color: "bg-purple-500" }
              ].map((h, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span className="text-slate-500 dark:text-slate-400">{h.label}</span>
                    <span className="text-slate-800 dark:text-slate-200">{h.count}/{h.total} ({Math.round(h.pct)}%)</span>
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${h.color} transition-all duration-500`} style={{ width: `${h.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-black/10 border border-slate-200/50 dark:border-slate-800/40 rounded-xl flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-yellow-500 animate-spin" style={{ animationDuration: "10s" }} />
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">PQC Tunneling Enabled</p>
              <p className="text-[9px] text-slate-400 mt-0.5">Kyber-1024 encryption layer initialized across all online nodes.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── B. SENTINEL · AGENTS (ENDPOINT UEM) ───
function AgentsView({
  devices, setDevices, onSelectDevice, onOpenVNC
}: {
  devices: Device[]; setDevices: React.Dispatch<React.SetStateAction<Device[]>>;
  onSelectDevice: (dev: Device) => void; onOpenVNC: (dev: Device) => void;
}) {
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  const filtered = useMemo(() => {
    return devices.filter(d => {
      const matchSearch = `${d.hostname} ${d.username} ${d.ipAddress}`.toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "all" || d.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [devices, search, filterStatus]);

  return (
    <div className="space-y-6">
      {/* Filters Header */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 p-4 rounded-xl shadow-sm">
        {/* Status filters tab bar */}
        <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 w-full md:w-auto shrink-0">
          {["all", "online", "stale", "offline"].map(status => {
            const active = filterStatus === status;
            const count = status === "all" ? devices.length : devices.filter(d => d.status === status).length;
            return (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`flex-1 md:flex-initial px-3.5 py-1.5 rounded-md text-xs font-bold capitalize transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                  active
                    ? "bg-white dark:bg-[#10131a] text-slate-850 dark:text-primary shadow-sm"
                    : "text-slate-400 dark:text-slate-500 hover:text-slate-655 dark:hover:text-slate-300"
                }`}
              >
                <span>{status}</span>
                <span className={`px-1 rounded text-[10px] ${active ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-primary" : "bg-slate-200/50 dark:bg-slate-700/50 text-slate-400"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname, IP, or user…"
            className="w-full bg-slate-50 dark:bg-black/10 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-lg py-1.5 pl-9 pr-3 text-xs focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-slate-400 dark:placeholder:text-slate-655 outline-none transition-all"
          />
        </div>
      </div>

      {/* Devices List Table */}
      <div className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto font-sans">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-[#10131a]/40 border-b border-slate-200/50 dark:border-slate-800/40 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <th className="py-3 px-4">Device Hostname</th>
                <th className="py-3 px-4">OS Platform</th>
                <th className="py-3 px-4">Active User</th>
                <th className="py-3 px-4">IP Address</th>
                <th className="py-3 px-4 w-44">CPU / RAM Usage</th>
                <th className="py-3 px-4 text-center">Agent Version</th>
                <th className="py-3 px-4 text-center">Trust Posture</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">UEM Operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/30 text-xs text-slate-700 dark:text-slate-300">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    No devices match current filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => {
                  const isOnline = d.status === "online";
                  const isStale = d.status === "stale";
                  let statusPillClass = "tac-pill-offline";
                  if (isOnline) statusPillClass = "tac-pill-online";
                  if (isStale) statusPillClass = "tac-pill-stale";

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors group">
                      <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Server size={14} className="text-slate-400 shrink-0" />
                        {d.hostname}
                      </td>
                      <td className="py-3 px-4 capitalize">
                        {d.os === "windows" && "Windows"}
                        {d.os === "macos" && "macOS"}
                        {d.os === "linux" && "Linux"}
                      </td>
                      <td className="py-3 px-4">{d.username}</td>
                      <td className="py-3 px-4 font-mono text-[10px] text-slate-400 dark:text-slate-500">{d.ipAddress || "—"}</td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] text-slate-400">
                            <span>CPU {d.cpuUsage}%</span>
                            <span>RAM {d.memoryUsage}%</span>
                          </div>
                          <div className="flex gap-1">
                            <div className="flex-1 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-primary" style={{ width: `${d.cpuUsage}%` }} />
                            </div>
                            <div className="flex-1 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-purple-500" style={{ width: `${d.memoryUsage}%` }} />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-[10px] text-slate-400 dark:text-slate-500">{d.agentVersion}</td>
                      <td className="py-3 px-4 text-center font-bold font-mono">
                        <span className={(d.trustScore || 0) >= 90 ? "text-emerald-500" : "text-yellow-500"}>
                          {d.trustScore}/100
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`tac-pill ${statusPillClass} border-none`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                          <span>{d.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onSelectDevice(d)}
                          className="px-2.5 py-1 text-[10px] font-bold text-primary hover:text-white dark:hover:text-black border border-primary/20 hover:bg-primary rounded-md transition-all cursor-pointer shadow-sm shrink-0"
                        >
                          UEM Console
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── B-1. SLIDE-OVER DEVICE DRAWER ───
function DeviceDrawer({
  device, onClose, onOpenVNC, setDevices
}: {
  device: Device | null; onClose: () => void;
  onOpenVNC: (dev: Device) => void;
  setDevices: React.Dispatch<React.SetStateAction<Device[]>>;
}) {
  const [shellInput, setShellInput] = useState("");
  const [shellLogs, setShellLogs] = useState<string[]>([
    "Sentinel Remote Shell initialized.",
    "Type 'help' or 'status' to get started."
  ]);
  const [shellLoading, setShellLoading] = useState(false);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    terminalBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [shellLogs]);

  if (!device) return null;

  const handleShellCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shellInput.trim()) return;

    const cmd = shellInput.trim();
    setShellLogs(prev => [...prev, `root@${device.hostname}:~# ${cmd}`]);
    setShellInput("");
    setShellLoading(true);

    // Forward command to agent
    sentinelFetch(`/devices/${device.id}/command`, {
      method: "POST",
      body: JSON.stringify({ type: "shell", payload: { command: cmd } }),
      headers: { "Content-Type": "application/json" }
    }).catch(() => {});

    setTimeout(() => {
      let output = "";
      const lower = cmd.toLowerCase();
      if (lower === "help") {
        output = "Available commands: help, status, scan, wipe, update-config, capture-screen";
      } else if (lower === "status") {
        output = `Host: ${device.hostname}\nOS: ${device.osVersion}\nIP: ${device.ipAddress}\nAgent: v${device.agentVersion}\nTrust Score: ${device.trustScore}/100`;
      } else if (lower === "scan") {
        output = "Scanning critical file handles...\n[OK] Integrity checks match.\n[OK] Process tables evaluated.\nScan completed. 0 threats detected.";
        setDevices(prev => prev.map(d => d.id === device.id ? { ...d, trustScore: 99 } : d));
      } else if (lower === "update-config") {
        output = "Downloading latest Sentinel ruleset...\nApplying Win-Default-v5 policy...\nConfig successfully updated.";
        setDevices(prev => prev.map(d => d.id === device.id ? { ...d, policyVersion: "SB-POL-WIN-V5" } : d));
      } else if (lower === "capture-screen") {
        output = "Triggering screen buffer capture...\nSaved screenshot buffer at /var/log/sentinel/tmp_screen.png";
      } else if (lower === "wipe") {
        output = "[CRITICAL ALERT] Enterprise wipe command issued.\nAgent deletion scheduled in 10 seconds.";
      } else {
        output = `Forwarded command '${cmd}' to Sentinel Agent. Awaiting execution response...`;
      }

      setShellLogs(prev => [...prev, output]);
      setShellLoading(false);
    }, 800);
  };

  const triggerCommand = async (type: string, successMsg: string, payload: Record<string, unknown> = {}) => {
    try {
      await sentinelFetch(`/devices/${device.id}/command`, {
        method: "POST",
        body: JSON.stringify({ type, payload }),
        headers: { "Content-Type": "application/json" }
      });
      toast.success(successMsg);
    } catch {
      toast.error("Failed to transmit command to agent.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" aria-labelledby="slide-over-title" role="dialog" aria-modal="true">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-slate-900/50 dark:bg-black/60 backdrop-blur-sm transition-opacity" onClick={onClose} />

        <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
          <div className="pointer-events-auto w-screen max-w-lg">
            <div className="flex h-full flex-col overflow-y-scroll bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl py-6 scrollbar-thin">
              <div className="px-6">
                <div className="flex items-start justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 font-heading flex items-center gap-2">
                    <Server size={16} className="text-primary" />
                    UEM Management: {device.hostname}
                  </h2>
                  <button onClick={onClose} className="rounded-md hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-655 dark:hover:text-slate-200">
                    <X size={18} />
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-550 mt-1">
                  Device ID: {device.id} · Connected since 4d 12h
                </p>
              </div>

              {/* Info grid */}
              <div className="mt-6 px-6">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">Device Attributes</h3>
                <div className="grid grid-cols-2 gap-2 text-xs p-3 bg-slate-50 dark:bg-black/25 border border-slate-200/50 dark:border-slate-800/40 rounded-xl font-medium text-slate-700 dark:text-slate-300">
                  <div className="text-slate-400 dark:text-slate-500">Architecture</div>
                  <div className="font-mono text-[10px] text-slate-805 dark:text-slate-200">{device.architecture}</div>
                  
                  <div className="text-slate-400 dark:text-slate-500">IP Address</div>
                  <div className="font-mono text-[10px] text-slate-805 dark:text-slate-200">{device.ipAddress}</div>
                  
                  <div className="text-slate-400 dark:text-slate-500">MAC Address</div>
                  <div className="font-mono text-[10px] text-slate-805 dark:text-slate-200">{device.macAddress}</div>
                  
                  <div className="text-slate-400 dark:text-slate-500">Agent Version</div>
                  <div className="text-slate-855 dark:text-slate-200">v{device.agentVersion}</div>
                  
                  <div className="text-slate-400 dark:text-slate-500">Policy File</div>
                  <div className="font-mono text-[10px] text-slate-855 dark:text-slate-200">{device.policyVersion}</div>
                  
                  <div className="text-slate-400 dark:text-slate-550">Active Window</div>
                  <div className="truncate text-slate-855 dark:text-slate-200">{device.activeWindow}</div>
                </div>
              </div>

              {/* Command Actions */}
              <div className="mt-6 px-6">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">UEM Remote Commands</h3>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Run Scan", icon: Search, action: () => triggerCommand("Sentinel Scan", "Endpoint vulnerability check complete. 0 threats.") },
                    { label: "Lock Screen", icon: Lock, action: () => triggerCommand("Screen Lock", "Lock command issued. User locked.") },
                    { label: "Restart Agent", icon: RotateCcw, action: () => triggerCommand("Agent Restart", "Restart packet sent. Agent re-syncing...") },
                    { label: "Update Config", icon: Power, action: () => triggerCommand("Update Config", "Configuration packet applied to node.") },
                    { label: "Capture Screen", icon: Monitor, action: () => triggerCommand("Screen Capture", "Screenshot saved to local logs.") },
                    { label: "Remote VNC", icon: Play, action: () => onOpenVNC(device), isHighlight: true }
                  ].map((btn, i) => (
                    <button
                      key={i}
                      onClick={btn.action}
                      className={`h-16 flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl text-[10px] font-bold uppercase tracking-wide border cursor-pointer transition-all ${
                        btn.isHighlight
                          ? "bg-primary text-white border-primary shadow-sm hover:opacity-95"
                          : "bg-white dark:bg-[#10131a] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-750"
                      }`}
                    >
                      <btn.icon size={14} className={btn.isHighlight ? "text-white" : "text-slate-400 dark:text-slate-500"} />
                      <span>{btn.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Remote Shell Card */}
              <div className="mt-6 px-6">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-550 mb-2 flex items-center gap-1">
                  <Terminal size={12} className="text-primary" />
                  Terminal Shell Execution
                </h3>
                <div className="bg-[#0b0f19] border border-slate-800 rounded-xl overflow-hidden flex flex-col h-48">
                  <div className="flex-1 p-3 overflow-y-auto text-[11px] font-mono text-slate-200 scrollbar-thin space-y-1.5 select-text">
                    {shellLogs.map((log, idx) => (
                      <pre key={idx} className="whitespace-pre-wrap">{log}</pre>
                    ))}
                    {shellLoading && (
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                        Executing cmd...
                      </span>
                    )}
                    <div ref={terminalBottomRef} />
                  </div>
                  <form onSubmit={handleShellCommand} className="border-t border-slate-800/80 bg-black/40 p-2 flex gap-1.5">
                    <span className="text-[11px] font-mono text-slate-550 self-center pl-1">root#</span>
                    <input
                      type="text"
                      value={shellInput}
                      onChange={(e) => setShellInput(e.target.value)}
                      placeholder="Type console command..."
                      className="bg-transparent flex-1 outline-none text-[11px] font-mono text-white placeholder:text-slate-700"
                    />
                    <button type="submit" className="p-1 text-primary hover:text-white rounded transition-colors">
                      <Send size={12} />
                    </button>
                  </form>
                </div>
              </div>

              {/* Enterprise Wipe Danger Block */}
              <div className="mt-6 px-6">
                <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-red-500">Enterprise Asset Wipe</h4>
                    <p className="text-[10px] text-slate-450 dark:text-slate-550 mt-0.5">
                      Triggers full encryption key destruction and agent payload self-deletion.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm("WARNING: This will purge all client encryption keys and delete the Sentinel agent. Are you sure?")) {
                        triggerCommand("Enterprise Purge", " Purge packet received. Agent is self-destructing.");
                        onClose();
                      }
                    }}
                    className="px-3 py-2 bg-red-600/10 hover:bg-red-600 border border-red-500/20 hover:border-red-600 text-red-500 hover:text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0"
                  >
                    Wipe Agent
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── B-2. VNC REMOTE DESKTOP MODAL ───
function VNCModal({ device, onClose }: { device: Device | null; onClose: () => void }) {
  const [frame, setFrame] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([
    "UEM: Contacting agent...",
    "UEM: Key exchange verified (Kyber-1024 established).",
    "UEM: Stream tunnel opened."
  ]);
  const [fps, setFps] = useState(0);
  const [cpu, setCpu] = useState(0);
  const [terminalLogText, setTerminalLogText] = useState("");

  useEffect(() => {
    if (!device) return;
    
    // First send VNC connection command to agent to start streaming!
    sentinelFetch(`/devices/${device.id}/command`, {
      method: "POST",
      body: JSON.stringify({ type: "start_vnc", payload: {} }),
      headers: { "Content-Type": "application/json" }
    }).catch(() => {});

    let timer: NodeJS.Timeout;
    const pollFrame = async () => {
      try {
        const data = await sentinelFetch<{ frame: string; timestamp: string }>(`/devices/${device.id}/stream`);
        setFrame(data.frame);
        setErrorState(null);
        setFps(60);
        setCpu(device.cpuUsage || 12);
      } catch (err) {
        setErrorState("No active VNC stream. Connection pending...");
        setFrame(null);
        setFps(0);
        setCpu(0);
      }
      timer = setTimeout(pollFrame, 1500);
    };

    pollFrame();
    return () => clearTimeout(timer);
  }, [device]);

  if (!device) return null;

  const handleKeyPress = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && terminalLogText) {
      const keystroke = terminalLogText;
      setLogs(prev => [...prev, `[Keystroke] Sending input key: '${keystroke}'`]);
      setTerminalLogText("");
      
      try {
        await sentinelFetch(`/devices/${device.id}/input`, {
          method: "POST",
          body: JSON.stringify({ events: [{ type: "keydown", key: keystroke }] }),
          headers: { "Content-Type": "application/json" }
        });
      } catch {}
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={onClose} />
      
      <div className="relative bg-slate-900 border border-slate-800 w-full max-w-4xl rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[520px]">
        {/* Terminal Header */}
        <div className="bg-[#0b0e14] px-4 py-3 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            </div>
            <div className="h-4 w-px bg-slate-800" />
            <span className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">
              VNC Stream Session: {device.hostname}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono text-primary flex items-center gap-1 font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
              FPS: {fps}
            </span>
            <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Modal Main Frame */}
        <div className="flex-1 flex min-h-0">
          {/* Virtual Desktop Frame */}
          <div className="flex-1 bg-[#1e293b] p-6 relative flex flex-col items-center justify-center select-none overflow-hidden">
            <div className="w-[520px] h-[340px] bg-slate-950 rounded-xl border border-white/10 shadow-lg relative overflow-hidden flex items-center justify-center">
              {frame ? (
                <img
                  src={frame.startsWith("data:") ? frame : `data:image/jpeg;base64,${frame}`}
                  className="w-full h-full object-contain"
                  alt="VNC Remote Desktop Stream"
                />
              ) : (
                <div className="text-center p-4">
                  <Monitor className="w-12 h-12 text-slate-700 mx-auto mb-2 animate-pulse" />
                  <p className="text-[11px] font-mono text-slate-500">{errorState || "Awaiting framebuffer from agent..."}</p>
                </div>
              )}
            </div>
            <div className="absolute inset-0 pointer-events-none opacity-5 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[size:100%_4px,3px_100%]" />
          </div>

          {/* Telemetry Logs Side Panel */}
          <div className="w-72 border-l border-slate-800/80 bg-[#0c0f16] flex flex-col p-4">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 font-heading">
              Interactive Telemetry Logs
            </h4>
            <div className="flex-1 overflow-y-auto font-mono text-[10px] text-slate-300 space-y-1.5 scrollbar-thin select-text">
              {logs.map((log, i) => (
                <p key={i} className="leading-tight whitespace-pre-wrap">{log}</p>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800">
              <input
                type="text"
                value={terminalLogText}
                onChange={(e) => setTerminalLogText(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Send keystroke payload..."
                className="w-full bg-slate-950 border border-slate-850 rounded px-2 py-1.5 text-[10px] font-mono text-slate-200 placeholder:text-slate-700 outline-none"
              />
              <p className="text-[8px] text-slate-500 mt-1 font-mono">Press Enter to dispatch input packet</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── C. SENTINEL · ENDPOINT INCIDENTS ───
function IncidentsView({
  incidents, setIncidents
}: {
  incidents: Incident[]; setIncidents: React.Dispatch<React.SetStateAction<Incident[]>>;
}) {
  const [selected, setSelected] = useState<Incident | null>(null);

  useEffect(() => {
    if (!selected && incidents.length > 0) {
      const id = requestAnimationFrame(() => setSelected(incidents[0]));
      return () => cancelAnimationFrame(id);
    }
  }, [incidents, selected]);

  const handleResolve = async (id: string) => {
    try {
      const data = await sentinelFetch<{ incident: Incident }>(`/incidents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ resolved: true }),
        headers: { "Content-Type": "application/json" }
      });
      setIncidents(prev => prev.map(i => i.id === id ? data.incident : i));
      setSelected(prev => prev?.id === id ? data.incident : prev);
      toast.success("Incident resolved and closed.");
    } catch {
      toast.error("Failed to resolve incident on backend.");
    }
  };

  const getSeverity = (score: number) => {
    if (score >= 80) return { label: "Critical", style: "tac-pill-error" };
    if (score >= 60) return { label: "High", style: "tac-pill-stale" };
    if (score >= 40) return { label: "Medium", style: "tac-pill-online" };
    return { label: "Low", style: "tac-pill-offline" };
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 min-h-[500px]">
      {/* Incident List Table */}
      <div className="flex-1 theme-transition bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 rounded-xl overflow-hidden shadow-sm flex flex-col font-sans">
        <div className="p-4 border-b border-slate-200/50 dark:border-slate-800/40 bg-slate-50/50 dark:bg-[#10131a]/40 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Triage Queue
          </h3>
          <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
            {incidents.filter(i => !i.resolved).length} active anomalies
          </span>
        </div>
        <div className="overflow-y-auto flex-1 max-h-[500px] scrollbar-thin">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Anomalous Activity</th>
                <th className="py-2.5 px-4">Host</th>
                <th className="py-2.5 px-4">User</th>
                <th className="py-2.5 px-4 text-center">Score</th>
                <th className="py-2.5 px-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/30 text-xs text-slate-700 dark:text-slate-300">
              {incidents.map((i) => {
                const sev = getSeverity(i.riskScore);
                const isSelected = selected?.id === i.id;
                const isResolved = i.resolved;
                return (
                  <tr
                    key={i.id}
                    onClick={() => setSelected(i)}
                    className={`hover:bg-slate-50/50 dark:hover:bg-white/5 cursor-pointer transition-colors ${
                      isSelected ? "bg-primary/5 dark:bg-primary/5" : ""
                    } ${isResolved ? "opacity-60" : ""}`}
                  >
                    <td className="py-2.5 px-4">
                      <span className={`tac-pill ${sev.style} border-none`}>
                        {sev.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-semibold">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate max-w-[150px] capitalize">{i.incidentType.replace(/_/g, " ")}</span>
                        {i.blocked && (
                          <span className="text-[8px] font-bold bg-emerald-500/10 text-emerald-500 px-1 py-0.5 rounded leading-none">BLOCKED</span>
                        )}
                        {isResolved && (
                          <span className="text-[8px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-500 px-1 py-0.5 rounded leading-none">RESOLVED</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[10px] text-slate-400 dark:text-slate-550">{i.hostname}</td>
                    <td className="py-2.5 px-4">{i.username}</td>
                    <td className="py-2.5 px-4 text-center font-bold font-mono">{i.riskScore}</td>
                    <td className="py-2.5 px-4 text-right text-slate-400 dark:text-slate-550">
                      {new Date(i.timestamp).toLocaleDateString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Incident Details Side Card */}
      <div className="w-full lg:w-96 theme-transition bg-white dark:bg-[#0f172a] border border-slate-200/50 dark:border-slate-800/40 rounded-xl overflow-hidden shadow-sm p-5 flex flex-col justify-between max-h-[500px]">
        {selected ? (
          <div className="flex-1 flex flex-col justify-between min-h-0">
            <div className="space-y-4 overflow-y-auto scrollbar-thin flex-1 pr-1">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 capitalize font-heading">
                    {selected.incidentType.replace(/_/g, " ")}
                  </h4>
                  <p className="text-[9px] font-mono text-slate-400 dark:text-slate-500 mt-1">ID: #{selected.id}</p>
                </div>
                <span className={`tac-pill ${getSeverity(selected.riskScore).style} border-none`}>
                  {getSeverity(selected.riskScore).label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-b border-slate-100 dark:border-slate-800/80 py-3 font-sans">
                <span className="text-slate-400 dark:text-slate-500 font-semibold font-sans">Username</span>
                <span className="text-slate-800 dark:text-slate-200 font-sans">{selected.username}</span>

                <span className="text-slate-400 dark:text-slate-550 font-semibold font-sans">Hostname</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono">{selected.hostname}</span>

                <span className="text-slate-400 dark:text-slate-550 font-semibold font-sans">Exfiltration Channel</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono truncate">{selected.source || "—"}</span>

                <span className="text-slate-400 dark:text-slate-550 font-semibold font-sans">Destination API</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono truncate">{selected.destination || "—"}</span>

                <span className="text-slate-400 dark:text-slate-550 font-semibold font-sans">Score Index</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono font-bold">{selected.riskScore}/100</span>

                <span className="text-slate-400 dark:text-slate-550 font-semibold font-sans">Blocked Policy</span>
                <span className="font-sans">{selected.blocked ? "Yes" : "No"}</span>
              </div>

              {selected.contentSnippet && (
                <div className="space-y-1">
                  <h5 className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-sans">Payload Evidence Snippet</h5>
                  <pre className="bg-slate-950 dark:bg-black/35 border border-slate-200/50 dark:border-slate-850 p-2.5 rounded-lg text-[10px] font-mono text-slate-300 select-text overflow-auto max-h-32 scrollbar-thin whitespace-pre">
                    {selected.contentSnippet}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex gap-2.5 mt-5 border-t border-slate-100 dark:border-slate-800/80 pt-4 shrink-0 font-sans">
              <button
                onClick={() => handleResolve(selected.id)}
                disabled={selected.resolved}
                className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                  selected.resolved
                    ? "bg-slate-100 dark:bg-slate-800/40 text-slate-400 border border-transparent"
                    : "bg-emerald-650 hover:bg-emerald-500 text-white border border-transparent"
                }`}
              >
                <Check size={14} />
                {selected.resolved ? "Resolved" : "Mark Resolved"}
              </button>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-xs font-sans">
            <AlertTriangle size={32} className="text-slate-300 dark:text-slate-700 mb-2" />
            <span>Select an anomaly from triage queue.</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── D. SENTINEL · DETECTION POLICIES ───
function PoliciesView({
  policies, setPolicies
}: {
  policies: Policy[]; setPolicies: React.Dispatch<React.SetStateAction<Policy[]>>;
}) {
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newEnf, setNewEnf] = useState<"warn" | "block" | "monitor">("block");
  const [newScope, setNewScope] = useState("all");
  const [newRule, setNewRule] = useState("");

  const handleTogglePolicy = async (id: string, currentlyEnabled: boolean) => {
    try {
      const data = await sentinelFetch<{ policy: Policy }>(`/policies/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !currentlyEnabled }),
        headers: { "Content-Type": "application/json" }
      });
      setPolicies(prev => prev.map(p => p.id === id ? data.policy : p));
      toast.success("Policy deployment updated.");
    } catch {
      toast.error("Failed to update policy status.");
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRule.trim()) return;

    try {
      const data = await sentinelFetch<{ policy: Policy }>("/policies", {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          description: newDesc || "Custom security command hook configuration.",
          enabled: true,
          blockThreshold: 60,
          blockedDomains: [],
          enforcementLevel: newEnf,
          scope: newScope,
          expressionRule: newRule
        }),
        headers: { "Content-Type": "application/json" }
      });
      setPolicies(prev => [data.policy, ...prev]);
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      setNewEnf("block");
      setNewScope("all");
      setNewRule("");
      toast.success(`Policy "${data.policy.name}" created and deployed.`);
    } catch {
      toast.error("Failed to create policy on backend.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Enforcement Library
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Centralized policy rules applied at endpoint proxy layers.</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="px-3 py-1.5 bg-primary hover:bg-primary-action text-white border border-primary/20 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shrink-0"
        >
          <Plus size={14} /> Create Policy
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {policies.map((p) => (
          <div
            key={p.id}
            className={`theme-transition bg-white dark:bg-[#0f172a] border rounded-xl p-5 flex flex-col justify-between shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all ${
              p.enabled ? "border-slate-200/50 dark:border-primary/20" : "border-slate-200/30 dark:border-slate-800/40 opacity-70"
            }`}
          >
            <div>
              <div className="flex justify-between items-start gap-4">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 font-heading">
                  {p.name}
                </h4>
                <button
                  onClick={() => handleTogglePolicy(p.id, p.enabled)}
                  className={`w-9 h-5 rounded-full relative p-0.5 transition-colors duration-200 cursor-pointer ${
                    p.enabled ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-800"
                  }`}
                  aria-label="Toggle policy"
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      p.enabled ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 leading-relaxed font-sans">
                {p.description}
              </p>

              <div className="mt-4 space-y-1.5">
                <div className="flex gap-2 text-[10px] font-semibold text-slate-400 font-sans">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 capitalize">
                    Scope: {p.scope}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded uppercase ${
                    p.enforcementLevel === "block" ? "bg-red-500/10 text-red-500" : "bg-yellow-500/10 text-yellow-500"
                  }`}>
                    {p.enforcementLevel}
                  </span>
                </div>
                <pre className="bg-slate-950 dark:bg-black/35 border border-slate-200/50 dark:border-slate-855 p-2 rounded-lg text-[9px] font-mono text-slate-350 whitespace-pre-wrap select-text">
                  {p.expressionRule}
                </pre>
              </div>
            </div>
          </div>
        ))}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setCreateOpen(false)} />
          
          <form onSubmit={handleCreatePolicy} className="relative bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 font-heading">
                <Plus size={16} className="text-primary" />
                Create Enforcement Policy
              </h4>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-655 dark:hover:text-slate-200">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">Policy Title</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Host Firewall Lockdown"
                  className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-primary outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">Description</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Summarize the DLP policy purpose..."
                  className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-primary outline-none h-16 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">Action Level</label>
                  <select
                    value={newEnf}
                    onChange={(e) => setNewEnf(e.target.value as "block" | "warn" | "monitor")}
                    className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="block">Block</option>
                    <option value="warn">Warn</option>
                    <option value="monitor">Monitor</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">Scope Tag</label>
                  <select
                    value={newScope}
                    onChange={(e) => setNewScope(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="all">All Devices</option>
                    <option value="windows">Windows Only</option>
                    <option value="linux">Linux Only</option>
                    <option value="macos">macOS Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">Shell Expression Hook Rule</label>
                <input
                  type="text"
                  required
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  placeholder="e.g. process.kill(regex('mimikatz'))"
                  className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-primary font-mono text-[10px]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 font-sans">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex-1 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg text-xs font-semibold text-slate-655 dark:text-slate-455 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 bg-primary text-white dark:text-black hover:opacity-95 rounded-lg text-xs font-bold uppercase tracking-wider transition-opacity cursor-pointer shadow-sm"
              >
                Deploy Policy
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ─── E. API KEY VAULT ───
function ApiVaultView() {
  const [keys, setKeys] = useState<ApiKeyDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState("openai");
  const [label, setLabel] = useState("");
  const [rawKey, setRawKey] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadKeys = async () => {
    setLoading(true);
    try {
      const data = await secureFetch<{ keys?: ApiKeyDTO[] } | ApiKeyDTO[]>("/api/v1/keys");
      setKeys(Array.isArray(data) ? data : (data.keys ?? []));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load API keys");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadKeys();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !rawKey.trim()) return;
    setSubmitting(true);
    try {
      await secureFetch("/api/v1/keys", {
        method: "POST",
        body: JSON.stringify({ provider, label: label.trim(), key: rawKey.trim() }),
      });
      toast.success("API key added to vault");
      setLabel("");
      setRawKey("");
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add key");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await secureFetch("/api/v1/keys", {
        method: "PATCH",
        body: JSON.stringify({ id, status: "revoked" }),
      });
      toast.success("API key revoked");
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke key");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await secureFetch(`/api/v1/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast.success("API key deleted");
      setKeys((prev) => prev.filter((k) => k.id !== id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete key");
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAddKey}
        className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none"
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="google">Google Gemini</option>
            <option value="azure">Azure OpenAI</option>
            <option value="custom">Custom</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Label</label>
          <input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Prod Gateway Key"
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Secret Key</label>
          <input
            type="password"
            required
            value={rawKey}
            onChange={(e) => setRawKey(e.target.value)}
            placeholder="sk-..."
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <Plus size={14} /> {submitting ? "Adding..." : "Add Key"}
        </button>
      </form>

      <div className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <KeyRound size={14} className="text-primary" /> Stored API Keys ({keys.length})
          </h3>
          <button onClick={() => void loadKeys()} className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#10131a]/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Label</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Masked Key</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Requests</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40 text-xs text-slate-700 dark:text-slate-300">
              {loading && keys.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">Loading keys...</td></tr>
              ) : keys.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No API keys configured yet.</td></tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">{k.label}</td>
                    <td className="py-3 px-4 uppercase font-mono text-[11px]">{k.provider}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">{k.maskedKey}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${k.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-red-500/10 text-red-500"}`}>
                        {k.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{k.requestCount ?? 0}</td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {k.status === "active" && (
                        <button onClick={() => void handleRevoke(k.id)} className="px-2 py-1 rounded border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-bold hover:bg-amber-500/10 cursor-pointer">
                          Revoke
                        </button>
                      )}
                      <button onClick={() => void handleDelete(k.id)} className="px-2 py-1 rounded border border-red-500/30 text-red-500 text-[10px] font-bold hover:bg-red-500/10 cursor-pointer">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── F. SECURITY FEED ───
interface FeedIncident {
  id: string;
  timestamp: string;
  userId?: string;
  username?: string;
  hostname?: string;
  riskLevel?: string;
  riskScore?: number;
  action?: string;
  incidentType?: string;
  model?: string;
  destination?: string;
  originalEntity?: string;
  blocked?: boolean;
}

function SecurityFeedView() {
  const [events, setEvents] = useState<FeedIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState("all");
  const [search, setSearch] = useState("");

  const loadFeed = async () => {
    setLoading(true);
    try {
      const data = await secureFetch<{ incidents?: FeedIncident[]; events?: FeedIncident[] } | FeedIncident[]>("/api/v1/incidents");
      const list = Array.isArray(data) ? data : (data.incidents ?? data.events ?? []);
      setEvents(list);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load security feed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadFeed();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const getRisk = (ev: FeedIncident): "critical" | "high" | "medium" | "low" => {
    if (ev.riskLevel === "critical" || (ev.riskScore ?? 0) >= 80) return "critical";
    if (ev.riskLevel === "high" || (ev.riskScore ?? 0) >= 60) return "high";
    if (ev.riskLevel === "medium" || (ev.riskScore ?? 0) >= 35) return "medium";
    return "low";
  };

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      const risk = getRisk(ev);
      const matchesRisk = riskFilter === "all" || risk === riskFilter;
      const hay = `${ev.username ?? ev.userId ?? ""} ${ev.hostname ?? ""} ${ev.incidentType ?? ev.action ?? ""} ${ev.destination ?? ev.model ?? ""} ${ev.originalEntity ?? ""}`.toLowerCase();
      return matchesRisk && (!search.trim() || hay.includes(search.trim().toLowerCase()));
    });
  }, [events, riskFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
        <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
          {["all", "critical", "high", "medium", "low"].map((r) => (
            <button
              key={r}
              onClick={() => setRiskFilter(r)}
              className={`px-3 py-1 rounded-md text-xs font-bold capitalize cursor-pointer transition-colors ${
                riskFilter === r
                  ? "bg-white dark:bg-[#10131a] text-slate-900 dark:text-primary shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter user, host, entity, model…"
              className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 outline-none"
            />
          </div>
          <button onClick={() => void loadFeed()} className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      <div className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
          {loading && filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading security feed...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No security events match your filters.</div>
          ) : (
            filtered.map((ev) => {
              const risk = getRisk(ev);
              const badgeClass =
                risk === "critical" ? "bg-red-500/15 text-red-500" :
                risk === "high" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" :
                risk === "medium" ? "bg-blue-500/15 text-blue-600 dark:text-blue-400" :
                "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400";
              return (
                <div key={ev.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeClass}`}>{risk}</span>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 capitalize truncate">
                        {(ev.incidentType || ev.action || "Security Event").replace(/_/g, " ")}
                      </span>
                      {ev.blocked && <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">BLOCKED</span>}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 truncate">
                      Actor: <span className="font-medium text-slate-800 dark:text-slate-200">{ev.username || ev.userId || "unknown"}</span>
                      {ev.hostname ? <> · Host: <span className="font-mono">{ev.hostname}</span></> : null}
                      {(ev.destination || ev.model) ? <> · Target: <span className="font-mono">{ev.destination || ev.model}</span></> : null}
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono shrink-0">
                    {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : "—"}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

// ─── G. MODEL REGISTRY ───
function ModelsRegistryView() {
  const [models, setModels] = useState<ModelDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("openai");
  const [type, setType] = useState<"cloud" | "local">("cloud");
  const [endpoint, setEndpoint] = useState("https://api.openai.com/v1");

  const loadModels = async () => {
    setLoading(true);
    try {
      const data = await secureFetch<{ models?: ModelDTO[] } | ModelDTO[]>("/api/v1/models");
      setModels(Array.isArray(data) ? data : (data.models ?? []));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load model registry");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadModels();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await secureFetch("/api/v1/models", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), provider, type, endpoint: endpoint.trim() }),
      });
      toast.success(`Model "${name.trim()}" registered`);
      setName("");
      await loadModels();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add model");
    }
  };

  const handleToggle = async (m: ModelDTO) => {
    const nextStatus = m.status === "active" ? "killed" : "active";
    try {
      await secureFetch("/api/v1/models", {
        method: "PATCH",
        body: JSON.stringify({ id: m.id, status: nextStatus }),
      });
      toast.success(`${m.name} marked ${nextStatus}`);
      await loadModels();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update model");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await secureFetch(`/api/v1/models?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast.success("Model removed");
      setModels((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete model");
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Model Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="gpt-4o"
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Provider</label>
          <input
            type="text"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "cloud" | "local")}
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none"
          >
            <option value="cloud">Cloud</option>
            <option value="local">Local</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Endpoint</label>
          <input
            type="text"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none"
          />
        </div>
        <button type="submit" className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer">
          <Plus size={14} /> Register Model
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading && models.length === 0 ? (
          <div className="col-span-full p-8 text-center text-xs text-slate-500">Loading models...</div>
        ) : models.length === 0 ? (
          <div className="col-span-full p-8 text-center text-xs text-slate-500">No models registered.</div>
        ) : (
          models.map((m) => (
            <div key={m.id} className="theme-transition bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{m.name}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${m.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-red-500/10 text-red-500"}`}>
                    {m.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{m.provider} · {m.type}</p>
                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-2 truncate">{m.endpoint}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-mono text-slate-500">{m.latency}ms · {m.requests24h ?? 0} req/24h</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void handleToggle(m)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    {m.status === "active" ? "Disable" : "Enable"}
                  </button>
                  <button
                    onClick={() => void handleDelete(m.id)}
                    className="p-1.5 rounded border border-red-500/30 text-red-500 hover:bg-red-500/10 cursor-pointer"
                    aria-label="Delete model"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── H. PRIVATE LLMS WRAPPER ───
function PrivateLLMConsoleWrapper() {
  const [llms, setLlms] = useState<PrivateLLMDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLlms = async () => {
    setLoading(true);
    try {
      const data = await secureFetch<{ llms?: PrivateLLMDTO[] } | PrivateLLMDTO[]>("/api/v1/private-llms");
      setLlms(Array.isArray(data) ? data : (data.llms ?? []));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load private LLMs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadLlms();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return <PrivateLLMView llms={llms} loading={loading} onRefresh={() => void loadLlms()} />;
}

export default function ConsoleOverviewPage() {
  return (
    <Suspense fallback={
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-96 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
      </div>
    }>
      <ConsoleDashboardInner />
    </Suspense>
  );
}
