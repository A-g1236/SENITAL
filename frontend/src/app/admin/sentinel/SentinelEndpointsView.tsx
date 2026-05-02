"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Monitor, Search } from "lucide-react";
import { toast } from "sonner";

import { Panel, EmptyState, TableRowSkeleton } from "../components";
import { cn } from "@/lib/utils";
import { sentinelFetch } from "./api";
import type { SentinelEndpoint } from "./types";

const OS_LABEL: Record<string, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

function relativeTime(iso: string) {
  const sec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export default function SentinelEndpointsView() {
  const [endpoints, setEndpoints] = useState<SentinelEndpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const d = await sentinelFetch<{ endpoints: SentinelEndpoint[] }>("/endpoints");
        setEndpoints(d.endpoints);
      } catch (e) {
        if (loading) toast.error((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = endpoints.filter((e) =>
    e.hostname.toLowerCase().includes(search.toLowerCase()) ||
    e.username.toLowerCase().includes(search.toLowerCase()),
  );

  const counts = {
    online: endpoints.filter((e) => e.status === "online").length,
    stale: endpoints.filter((e) => e.status === "stale").length,
    offline: endpoints.filter((e) => e.status === "offline").length,
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname or user"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-9 py-2 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"
          />
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest">
          <span className="text-emerald-500">{counts.online} online</span>
          <span className="text-amber-500">{counts.stale} stale</span>
          <span className="text-slate-400">{counts.offline} offline</span>
        </div>
      </div>

      <Panel title="Sentinel Agents" badge={`${endpoints.length}`} icon={<Monitor className="w-3.5 h-3.5" />}>
        {loading ? (
          <table className="w-full"><tbody>{Array.from({ length: 6 }).map((_, i) => <TableRowSkeleton key={i} />)}</tbody></table>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Monitor className="w-6 h-6" />} title="No agents registered" description="Install the Sentinel endpoint agent on your fleet to begin monitoring." />
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200">
                {["Host", "User", "OS", "Agent", "IP", "Last Seen", "Incidents", "Status"].map((h) => (
                  <th key={h} className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 text-[12px] font-mono font-semibold text-slate-700">{e.hostname}</td>
                  <td className="py-3 pr-4 text-[11px] text-slate-600">{e.username}</td>
                  <td className="py-3 pr-4 text-[11px] text-slate-600">
                    {OS_LABEL[e.os] ?? e.os} <span className="text-slate-400">{e.osVersion}</span>
                  </td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500">v{e.agentVersion}</td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500">{e.ipAddress}</td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-500">{relativeTime(e.lastSeen)}</td>
                  <td className="py-3 pr-4 text-[11px] font-mono text-slate-600 tabular-nums">{e.incidentCount}</td>
                  <td className="py-3">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      <span className={cn("w-1.5 h-1.5 rounded-full",
                        e.status === "online" ? "bg-emerald-500" :
                          e.status === "stale" ? "bg-amber-500" : "bg-slate-300")} />
                      {e.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </motion.div>
  );
}
