"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Monitor, Search, Shield, Cpu, HardDrive, Wifi, Activity,
  Terminal, RefreshCw, ChevronRight, Download, Copy, Check,
  Play, Trash2, X, Server, ArrowUpRight, Clock, Network, FileKey, TerminalSquare,
  Lock, PackageSearch, Code2
} from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, TableRowSkeleton } from "../components";
import { RemoteDesktopModal } from "./RemoteDesktopModal";
import { cn } from "@/lib/utils";
import { sentinelFetch } from "./api";
import type { SentinelEndpoint, FleetStats, DeviceCommand } from "./types";

const OS_ICON: Record<string, string> = { windows: "🪟", macos: "🍎", linux: "🐧", darwin: "🍎", ios: "📱", android: "🤖" };
const OS_LABEL: Record<string, string> = { windows: "Windows", macos: "macOS", linux: "Linux", darwin: "macOS", ios: "iOS", android: "Android" };

function relativeTime(iso: string) {
  const sec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function formatUptime(sec: number) {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
  return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h`;
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(1)} MB`;
  return `${(b / 1073741824).toFixed(2)} GB`;
}

function UsageBar({ value, max = 100, color }: { value: number; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

function MetricCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <span style={{ color }}>{icon}</span>
        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{label}</span>
      </div>
      <div className="text-xl font-bold text-slate-800 dark:text-slate-100 tabular-nums">{value}</div>
      {sub && <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// DEVICE DETAIL DRAWER
// ═══════════════════════════════════════════════════════
function DeviceDrawer({
  device, onClose, onCommand, onDelete, onStartRdp,
}: {
  device: SentinelEndpoint;
  onClose: () => void;
  onCommand: (id: string, type: string, payload?: string) => void;
  onDelete: (id: string) => void;
  onStartRdp: (device: SentinelEndpoint) => void;
}) {
  const [shellCmd, setShellCmd] = useState("");
  const [quarantinePath, setQuarantinePath] = useState("");

  const commands = [
    { type: "run_scan", label: "Full Scan", icon: <Shield className="w-3.5 h-3.5" />, color: "emerald" },
    { type: "collect_logs", label: "Collect Forensics", icon: <Terminal className="w-3.5 h-3.5" />, color: "blue" },
    { type: "restart_service", label: "Restart Agent", icon: <RefreshCw className="w-3.5 h-3.5" />, color: "amber" },
    { type: "update_now", label: "Update Agent", icon: <ArrowUpRight className="w-3.5 h-3.5" />, color: "purple" },
    { type: "get_software_inventory", label: "Software Inventory", icon: <PackageSearch className="w-3.5 h-3.5" />, color: "indigo" },
    { type: "lock_device", label: "Lock OS Screen", icon: <Lock className="w-3.5 h-3.5" />, color: "rose" },
  ];

  const [patchScript, setPatchScript] = useState("");
  const comps = device.components ? Object.values(device.components) : [];

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex justify-end" onClick={onClose}
    >
      <motion.div
        initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        className="w-[420px] bg-white dark:bg-slate-950 h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-800"
      >
        <div className="sticky top-0 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className={cn("w-2.5 h-2.5 rounded-full", device.status === "online" ? "bg-emerald-500 animate-pulse" : device.status === "stale" ? "bg-amber-500" : "bg-slate-300")} />
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{device.hostname}</h3>
              <p className="text-[10px] text-slate-400">{device.id}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-900"><X className="w-4 h-4 text-slate-400" /></button>
        </div>

        <div className="p-5 space-y-5">
          {/* Info Grid */}
          <div className="grid grid-cols-2 gap-3">
            {[
              ["User", device.username],
              ["Platform", `${OS_ICON[device.os] || "💻"} ${OS_LABEL[device.os] || device.os}`],
              ["Architecture", device.architecture || "—"],
              ["Agent", `v${device.agentVersion}`],
              ["IP Address", device.ipAddress || "—"],
              ["MAC Address", device.macAddress || "—"],
              ["Uptime", formatUptime(device.uptimeSeconds)],
              ["Active Window", device.activeWindow || "—"],
              ["Policy", device.policyVersion || "default"],
              ["Trust Score", `${device.trustScore ?? 100} / 100`],
            ].map(([label, val]) => (
              <div key={label as string} className="bg-slate-50 dark:bg-slate-900 rounded-lg p-2.5">
                <div className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">{label}</div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mt-0.5 truncate">{val}</div>
              </div>
            ))}
          </div>
 
          {/* Metrics */}
          <div className="space-y-3">
            <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">System Metrics</h4>
            {[
              { label: "CPU", value: device.cpuUsage, color: device.cpuUsage > 80 ? "#ef4444" : "#10b981" },
              { label: "Memory", value: device.memoryUsage, color: device.memoryUsage > 85 ? "#ef4444" : "#3b82f6" },
              { label: "Disk", value: device.diskUsage, color: device.diskUsage > 90 ? "#ef4444" : "#8b5cf6" },
            ].map((m) => (
              <div key={m.label}>
                <div className="flex justify-between mb-1">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{m.label}</span>
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">{m.value.toFixed(1)}%</span>
                </div>
                <UsageBar value={m.value} color={m.color} />
              </div>
            ))}
            <div className="flex gap-3 pt-1">
              <div className="flex-1 bg-slate-50 dark:bg-slate-900 rounded-lg p-2.5">
                <div className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase">Net Sent</div>
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">{formatBytes(device.networkBytesSent)}</div>
              </div>
              <div className="flex-1 bg-slate-50 dark:bg-slate-900 rounded-lg p-2.5">
                <div className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase">Net Recv</div>
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">{formatBytes(device.networkBytesReceived)}</div>
              </div>
            </div>
          </div>
 
          {/* Components */}
          {comps.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Components</h4>
              {comps.map((c) => (
                <div key={c.name} className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 rounded-lg px-3 py-2">
                  <div className={cn("w-1.5 h-1.5 rounded-full", c.status === "healthy" ? "bg-emerald-500" : c.status === "degraded" ? "bg-amber-500" : "bg-red-500")} />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex-1">{c.name.replace(/_/g, " ")}</span>
                  <span className={cn("text-[9px] font-bold uppercase", c.status === "healthy" ? "text-emerald-500" : "text-amber-500")}>{c.status}</span>
                </div>
              ))}
            </div>
          )}

          {/* Remote Commands */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Remote Commands</h4>
            <div className="grid grid-cols-2 gap-2">
              {commands.map((cmd) => (
                <button
                  key={cmd.type}
                  onClick={() => onCommand(device.id, cmd.type)}
                  className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-all"
                >
                  {cmd.icon}
                  {cmd.label}
                </button>
              ))}
            </div>
 
            {/* Block Shadow AI Domain */}
            <div className="mt-4 bg-slate-900 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2 text-[10px] font-mono text-emerald-400">
                <TerminalSquare className="w-3 h-3" />
                Block Shadow AI Domain on Host
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={shellCmd}
                  onChange={(e) => setShellCmd(e.target.value)}
                  placeholder="e.g. chatgpt.com"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-200 placeholder-slate-500 outline-none focus:border-slate-500"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && shellCmd.trim()) {
                      onCommand(device.id, "block_domain", shellCmd.trim());
                      setShellCmd("");
                    }
                  }}
                />
                <button
                  onClick={() => {
                    if (shellCmd.trim()) {
                      onCommand(device.id, "block_domain", shellCmd.trim());
                      setShellCmd("");
                    }
                  }}
                  className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded text-[10px] font-bold transition-colors"
                >
                  BLOCK
                </button>
              </div>
            </div>
            {/* Enterprise Wipe */}
            <div className="mt-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-850 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-red-700 dark:text-red-400">Enterprise Wipe</h4>
                  <p className="text-[10px] text-red-600 dark:text-red-500 mt-0.5">Disconnect device and destroy local agent config.</p>
                </div>
                <button
                  onClick={() => {
                    if (window.confirm("CRITICAL WARNING: This will permanently disconnect the agent from Sentinel. This action cannot be undone. Wipe device?")) {
                      onCommand(device.id, "wipe_device");
                    }
                  }}
                  className="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded text-[10px] font-bold transition-colors shadow-sm"
                >
                  WIPE DEVICE
                </button>
              </div>
            </div>

            <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2 text-[10px] font-bold text-slate-700 uppercase">
                <FileKey className="w-3 h-3 text-amber-500" />
                Quarantine File
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quarantinePath}
                  onChange={(e) => setQuarantinePath(e.target.value)}
                  placeholder="/path/to/malicious/file.exe"
                  className="flex-1 bg-white border border-slate-200 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-700 placeholder-slate-400 outline-none focus:border-slate-300"
                />
                <button
                  onClick={() => {
                    if (quarantinePath) {
                      if (window.confirm("Are you sure you want to quarantine this file? It will be encrypted and moved.")) {
                        onCommand(device.id, "quarantine_file", quarantinePath);
                        setQuarantinePath("");
                      }
                    }
                  }}
                  className="bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 px-3 py-1.5 rounded text-[10px] font-bold transition-colors"
                >
                  LOCK
                </button>
              </div>
            </div>

            {/* Interactive RDP */}
            <div className="mt-4 bg-indigo-50/50 border border-indigo-100 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2 text-[10px] font-bold text-indigo-700 uppercase">
                <Monitor className="w-3 h-3" />
                Live Session
              </div>
              <p className="text-[10px] text-slate-500 mb-2">Initiate an interactive VNC-style remote desktop session over the HTTP tunnel.</p>
              <button
                onClick={() => onStartRdp(device)}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded text-[10px] font-bold transition-colors"
              >
                CONNECT REMOTE DESKTOP
              </button>
            </div>
            
            {/* Endpoint App Deployment */}
            <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2 text-[10px] font-bold text-slate-700 uppercase">
                <Code2 className="w-3 h-3 text-indigo-500" />
                Deploy Managed Endpoint App / Extension
              </div>
              <input
                type="text"
                value={patchScript}
                onChange={(e) => setPatchScript(e.target.value)}
                placeholder="App package ID (e.g. sentinel-browser-blocker)"
                className="w-full bg-white border border-slate-200 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-700 placeholder-slate-400 outline-none focus:border-slate-300 mb-2"
              />
              <button
                onClick={() => {
                  if (patchScript.trim()) {
                    onCommand(device.id, "deploy_app", patchScript.trim());
                    setPatchScript("");
                  }
                }}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded text-[10px] font-bold transition-colors"
              >
                DEPLOY APP POLICY
              </button>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="border-t border-slate-200 pt-4 space-y-2">
            <button
              onClick={() => {
                if (window.confirm("WARNING: Isolating this host will block ALL network traffic except communication to the Sentinel dashboard. This cannot be undone remotely if the agent crashes.\n\nProceed with Network Isolation?")) {
                  onCommand(device.id, "isolate_network");
                }
              }}
              className="flex items-center justify-between px-3 py-2.5 bg-red-500 hover:bg-red-600 rounded-lg text-[11px] font-bold text-white w-full transition-all"
            >
              <div className="flex items-center gap-2"><Network className="w-3.5 h-3.5" /> ISOLATE HOST</div>
              <span className="text-[9px] bg-red-600/50 px-1.5 py-0.5 rounded">Quarantine</span>
            </button>
            <button
              onClick={() => { onDelete(device.id); onClose(); }}
              className="flex items-center gap-2 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg text-[11px] font-bold text-red-600 w-full justify-center transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Device
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════
// MAIN VIEW
// ═══════════════════════════════════════════════════════
export default function SentinelEndpointsView() {
  const [devices, setDevices] = useState<SentinelEndpoint[]>([]);
  const [fleetStats, setFleetStats] = useState<FleetStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [selectedDevice, setSelectedDevice] = useState<SentinelEndpoint | null>(null);
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<Set<string>>(new Set());
  const [policies, setPolicies] = useState<Array<{ id: string; name: string }>>([]);
  const [copied, setCopied] = useState(false);
  const [rdpDevice, setRdpDevice] = useState<SentinelEndpoint | null>(null);
  const [installOs, setInstallOs] = useState<"windows" | "unix">("windows");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatingKey, setGeneratingKey] = useState(false);

  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [simHost, setSimHost] = useState("");
  const [simUser, setSimUser] = useState("");
  const [simOs, setSimOs] = useState("windows");
  const [simIp, setSimIp] = useState("");
  const [simulating, setSimulating] = useState(false);

  const serverUrl = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || (typeof window !== "undefined" ? `${window.location.protocol}//${window.location.hostname}:8000` : "http://localhost:8000");
  const keyPlaceholder = generatedKey || "<YOUR_AGENT_KEY>";
  const installCmd = installOs === "windows"
    ? `$env:SENTINEL_SERVER_URL="${apiUrl}"; $env:SENTINEL_API_KEY="${keyPlaceholder}"; irm ${serverUrl}/install.ps1 | iex`
    : `curl -fsSL ${serverUrl}/install.sh | SENTINEL_SERVER_URL=${apiUrl} SENTINEL_API_KEY=${keyPlaceholder} bash`;

  const generateEnrollmentKey = async () => {
    setGeneratingKey(true);
    try {
      const res = await sentinelFetch<{ plaintextKey: string }>("/api-keys", {
        method: "POST",
        body: JSON.stringify({ label: `Endpoint-Deploy-${new Date().toISOString().slice(0, 10)}` }),
      });
      setGeneratedKey(res.plaintextKey);
      toast.success("Enrollment key generated and inserted into install command");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleSimulateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simHost.trim()) {
      toast.error("Hostname is required");
      return;
    }
    setSimulating(true);
    try {
      await sentinelFetch("/devices", {
        method: "POST",
        body: JSON.stringify({
          hostname: simHost.trim(),
          username: simUser.trim() || undefined,
          os: simOs,
          ip_address: simIp.trim() || undefined,
        }),
      });
      toast.success(`Successfully enrolled simulated device ${simHost}`);
      setShowSimulateModal(false);
      setSimHost("");
      setSimUser("");
      setSimOs("windows");
      setSimIp("");
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSimulating(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const [devRes, statsRes, polRes] = await Promise.all([
        sentinelFetch<{ devices: SentinelEndpoint[] }>(`/devices?status=${statusFilter}&platform=${platformFilter}&search=${search}`),
        sentinelFetch<FleetStats>("/devices/stats"),
        sentinelFetch<{ policies: Array<{ id: string; name: string }> }>("/policies"),
      ]);
      setDevices(devRes.devices);
      setFleetStats(statsRes);
      setPolicies(polRes.policies);
    } catch (e) {
      if (loading) toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, platformFilter, search]);

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  const sendCommand = async (deviceId: string, type: string, payload?: string) => {
    try {
      await sentinelFetch(`/devices/${deviceId}/command`, { method: "POST", body: JSON.stringify({ type, payload }) });
      toast.success(`Command "${type}" sent`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const deleteDevice = async (deviceId: string) => {
    try {
      await sentinelFetch(`/devices/${deviceId}`, { method: "DELETE" });
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
      toast.success("Device removed");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const sendBulkCommand = async (type: string) => {
    if (selectedDeviceIds.size === 0) return;
    try {
      await sentinelFetch("/devices/bulk-command", {
        method: "POST",
        body: JSON.stringify({ type, deviceIds: Array.from(selectedDeviceIds) }),
      });
      toast.success(`Sent "${type}" to ${selectedDeviceIds.size} devices`);
      setSelectedDeviceIds(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const assignBulkPolicy = async (policyId: string) => {
    if (selectedDeviceIds.size === 0) return;
    try {
      await Promise.all(
        Array.from(selectedDeviceIds).map((id) =>
          sentinelFetch(`/devices/${id}/policy`, {
            method: "PUT",
            body: JSON.stringify({ policyId }),
          })
        )
      );
      toast.success(`Assigned policy to ${selectedDeviceIds.size} devices`);
      setSelectedDeviceIds(new Set());
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const copyInstallCmd = () => {
    navigator.clipboard.writeText(installCmd);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleAll = (checked: boolean) => {
    if (checked) setSelectedDeviceIds(new Set(devices.map((d) => d.id)));
    else setSelectedDeviceIds(new Set());
  };

  const toggleOne = (id: string, checked: boolean) => {
    const s = new Set(selectedDeviceIds);
    if (checked) s.add(id);
    else s.delete(id);
    setSelectedDeviceIds(s);
  };

  const fs = fleetStats || { total: 0, online: 0, stale: 0, offline: 0, avgCpu: 0, avgMemory: 0, totalIncidents: 0, byPlatform: [] };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-5">

      {/* Fleet Stats */}
      <div className="grid grid-cols-5 gap-3">
        <MetricCard icon={<Server className="w-4 h-4" />} label="Total Devices" value={`${fs.total}`} sub={`${fs.byPlatform.map(p => `${p.count} ${p.platform}`).join(", ") || "No devices"}`} color="#3b82f6" />
        <MetricCard icon={<Activity className="w-4 h-4" />} label="Online" value={`${fs.online}`} sub={`${fs.total ? ((fs.online / fs.total) * 100).toFixed(0) : 0}% of fleet`} color="#10b981" />
        <MetricCard icon={<Cpu className="w-4 h-4" />} label="Avg CPU" value={`${fs.avgCpu}%`} sub="Fleet average" color="#8b5cf6" />
        <MetricCard icon={<HardDrive className="w-4 h-4" />} label="Avg Memory" value={`${fs.avgMemory}%`} sub="Fleet average" color="#f59e0b" />
        <MetricCard icon={<Shield className="w-4 h-4" />} label="Incidents" value={`${fs.totalIncidents}`} sub="Fleet total" color="#ef4444" />
      </div>

      {/* Deploy Banner */}
      <div className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-900/70 rounded-xl p-5 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h4 className="text-[13px] font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <Download className="w-4 h-4 text-emerald-600" /> Deploy SENITAL Endpoint Agent
              </h4>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setInstallOs("windows")}
                  className={cn("px-2.5 py-1 rounded-md cursor-pointer", installOs === "windows" ? "bg-primary text-primary-foreground" : "text-slate-500 dark:text-slate-400")}
                >
                  Windows (PowerShell)
                </button>
                <button
                  type="button"
                  onClick={() => setInstallOs("unix")}
                  className={cn("px-2.5 py-1 rounded-md cursor-pointer", installOs === "unix" ? "bg-primary text-primary-foreground" : "text-slate-500 dark:text-slate-400")}
                >
                  macOS / Linux
                </button>
              </div>
              <button
                type="button"
                onClick={generateEnrollmentKey}
                disabled={generatingKey}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
              >
                <FileKey className="w-3 h-3" /> {generatingKey ? "Generating..." : generatedKey ? "Regenerate Key" : "Generate Enrollment Key"}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">Generates an authenticated enrollment key and installs the endpoint DLP + Shadow AI Blocker agent.</p>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-950 rounded-lg px-4 py-2.5 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-200 max-w-3xl shadow-sm">
              <span className="text-emerald-600 select-none">{installOs === "windows" ? "PS>" : "$"}</span>
              <code className="flex-1 truncate select-all">{installCmd}</code>
              <button onClick={copyInstallCmd} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0 cursor-pointer" title="Copy install command">
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div className="flex flex-row lg:flex-col gap-2 shrink-0">
            <a href="/install.sh" download="install.sh" className="flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg transition-all shadow-sm">
              <Download className="w-3.5 h-3.5" /> macOS / Linux
            </a>
            <a href="/install.ps1" download="install.ps1" className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px] rounded-lg transition-all border border-slate-200 dark:border-slate-700 shadow-sm">
              <Download className="w-3.5 h-3.5 text-slate-500" /> Windows
            </a>
            <button onClick={() => setShowSimulateModal(true)} className="flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] rounded-lg transition-all shadow-sm cursor-pointer">
              <Cpu className="w-3.5 h-3.5" /> Simulate Device
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname, user, or IP..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-9 py-2 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"
          />
        </div>
        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
          {["all", "online", "stale", "offline"].map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={cn("px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
                statusFilter === s ? "bg-white text-slate-800 shadow-sm" : "text-slate-400 hover:text-slate-500"
              )}>{s}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
          {["all", "macos", "windows", "linux", "ios", "android"].map((p) => (
            <button key={p} onClick={() => setPlatformFilter(p)}
              className={cn("px-2.5 py-1.5 rounded-md text-[10px] font-bold transition-all",
                platformFilter === p ? "bg-white text-slate-800 shadow-sm" : "text-slate-400 hover:text-slate-500"
              )}>{p === "all" ? "All" : OS_ICON[p] || p}</button>
          ))}
        </div>
      </div>

      {/* Bulk Actions Banner */}
      <AnimatePresence>
        {selectedDeviceIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
            className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-4 py-2"
          >
            <div className="flex items-center gap-3 text-sm font-medium text-blue-800">
              <Check className="w-4 h-4 text-blue-600" />
              {selectedDeviceIds.size} devices selected
            </div>
            <div className="flex items-center gap-2">
              <select
                onChange={(e) => {
                  if (e.target.value) assignBulkPolicy(e.target.value);
                  e.target.value = "";
                }}
                className="text-xs bg-white border border-blue-200 rounded px-2 py-1 outline-none cursor-pointer"
              >
                <option value="">Assign Policy...</option>
                {policies.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button onClick={() => sendBulkCommand("run_scan")} className="text-xs bg-white hover:bg-blue-100 border border-blue-200 rounded px-3 py-1 font-medium transition-colors">
                Run Scan
              </button>
              <button onClick={() => sendBulkCommand("update_now")} className="text-xs bg-white hover:bg-blue-100 border border-blue-200 rounded px-3 py-1 font-medium transition-colors">
                Update Agents
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Device Table */}
      <Panel title="Fleet Devices" badge={`${devices.length}`} icon={<Monitor className="w-3.5 h-3.5" />}>
        {loading ? (
          <table className="w-full"><tbody>{Array.from({ length: 6 }).map((_, i) => <TableRowSkeleton key={i} />)}</tbody></table>
        ) : devices.length === 0 ? (
          <EmptyState icon={<Monitor className="w-6 h-6" />} title="No agents registered" description="Install the Sentinel endpoint agent on your fleet to begin monitoring." />
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="pb-3 pr-3 w-8">
                  <input
                    type="checkbox"
                    checked={devices.length > 0 && selectedDeviceIds.size === devices.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
                {["Host", "User", "Platform", "Agent", "IP", "CPU", "MEM", "Last Seen", "Incidents", "Trust", "Status", ""].map((h) => (
                  <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => (
                <tr key={d.id} className={cn("hover:bg-slate-50 cursor-pointer group", selectedDeviceIds.has(d.id) && "bg-blue-50/50 hover:bg-blue-50/80")} onClick={() => setSelectedDevice(d)}>
                  <td className="py-3 pr-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedDeviceIds.has(d.id)}
                      onChange={(e) => toggleOne(d.id, e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3 pr-3 text-[12px] font-mono font-semibold text-slate-700">{d.hostname}</td>
                  <td className="py-3 pr-3 text-[11px] text-slate-600">{d.username}</td>
                  <td className="py-3 pr-3 text-[11px] text-slate-600">
                    {OS_ICON[d.os] || "💻"} {OS_LABEL[d.os] ?? d.os}
                  </td>
                  <td className="py-3 pr-3 text-[11px] font-mono text-slate-500">v{d.agentVersion}</td>
                  <td className="py-3 pr-3 text-[11px] font-mono text-slate-500">{d.ipAddress}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-1.5">
                      <UsageBar value={d.cpuUsage} color={d.cpuUsage > 80 ? "#ef4444" : "#10b981"} />
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums w-8">{d.cpuUsage.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-1.5">
                      <UsageBar value={d.memoryUsage} color={d.memoryUsage > 85 ? "#ef4444" : "#3b82f6"} />
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums w-8">{d.memoryUsage.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-[11px] font-mono text-slate-500">{relativeTime(d.lastSeen)}</td>
                  <td className="py-3 pr-3 text-[11px] font-mono text-slate-600 tabular-nums">{d.incidentCount}</td>
                  <td className="py-3 pr-3">
                    <span className={cn("text-[11px] font-bold px-1.5 py-0.5 rounded",
                      (d.trustScore ?? 100) >= 80 ? "bg-emerald-100 text-emerald-700" :
                      (d.trustScore ?? 100) >= 50 ? "bg-amber-100 text-amber-700" :
                      "bg-red-100 text-red-700"
                    )}>
                      {d.trustScore ?? 100}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      <span className={cn("w-1.5 h-1.5 rounded-full",
                        d.status === "online" ? "bg-emerald-500" :
                        d.status === "stale" ? "bg-amber-500" : "bg-slate-300")} />
                      {d.status}
                    </span>
                  </td>
                  <td className="py-3">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      {/* Device Detail Drawer */}
      <AnimatePresence>
        {selectedDevice && (
          <DeviceDrawer
            device={selectedDevice}
            onClose={() => setSelectedDevice(null)}
            onCommand={sendCommand}
            onDelete={deleteDevice}
            onStartRdp={(device) => setRdpDevice(device)}
          />
        )}
      </AnimatePresence>

      {/* Remote Desktop Modal */}
      <AnimatePresence>
        {rdpDevice && (
          <RemoteDesktopModal
            deviceId={rdpDevice.id}
            hostname={rdpDevice.hostname}
            onClose={() => setRdpDevice(null)}
            onCommand={sendCommand}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
