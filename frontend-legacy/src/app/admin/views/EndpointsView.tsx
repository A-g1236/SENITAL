"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Monitor, Search } from "lucide-react";
import { Panel, EmptyState, TableRowSkeleton, StatusDot } from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { relativeTime } from "@/lib/utils";
import type { Endpoint } from "@/lib/types";
import { toast } from "sonner";

const OS_LABEL: Record<Endpoint["os"], string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

export default function EndpointsView() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const d = await apiFetch<{ endpoints: Endpoint[] }>("/api/v1/endpoints");
        setEndpoints(d.endpoints);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  const filtered = endpoints.filter(
    (e) =>
      e.hostname.toLowerCase().includes(search.toLowerCase()) ||
      e.username.toLowerCase().includes(search.toLowerCase()),
  );

  const counts = {
    online: endpoints.filter((e) => e.status === "online").length,
    stale: endpoints.filter((e) => e.status === "stale").length,
    offline: endpoints.filter((e) => e.status === "offline").length,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-4"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname or user"
            className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest">
          <span className="text-emerald-600">{counts.online} online</span>
          <span className="text-amber-600">{counts.stale} stale</span>
          <span className="text-slate-400">{counts.offline} offline</span>
        </div>
      </div>

      <Panel
        title="Endpoint Agents"
        badge={`${endpoints.length}`}
        icon={<Monitor className="w-3.5 h-3.5" />}
      >
        {loading ? (
          <table className="w-full">
            <tbody>
              {Array.from({ length: 6 }).map((_, i) => (
                <TableRowSkeleton key={i} cols={7} />
              ))}
            </tbody>
          </table>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Monitor className="w-6 h-6" />}
            title="No endpoints registered"
            description="Install the Sentinel agent on your fleet to begin monitoring."
          />
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-left min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200">
                  {["Host", "User", "OS", "Agent", "IP", "Last Seen", "Incidents", "Status"].map((h) => (
                    <th
                      key={h}
                      className="pb-3 px-5 first:pl-5 last:pr-5 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-3 px-5 text-[12px] font-mono font-semibold text-slate-700">
                      {e.hostname}
                    </td>
                    <td className="py-3 px-5 text-[11px] text-slate-600">{e.username}</td>
                    <td className="py-3 px-5 text-[11px] text-slate-600">
                      {OS_LABEL[e.os]} <span className="text-slate-400">{e.osVersion}</span>
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500">v{e.agentVersion}</td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500">{e.ipAddress}</td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500">
                      {relativeTime(e.lastSeen)}
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-600 tabular-nums">
                      {e.incidentCount}
                    </td>
                    <td className="py-3 px-5">
                      <StatusDot status={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </motion.div>
  );
}
