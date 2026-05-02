"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Users as UsersIcon, Search } from "lucide-react";
import { Panel, EmptyState, RiskBadge, TableRowSkeleton, StatusDot } from "@/components/sentinel/Shared";
import { apiFetch } from "@/lib/api";
import { relativeTime } from "@/lib/utils";
import type { User } from "@/lib/types";
import { toast } from "sonner";

export default function UsersView() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<{ users: User[] }>("/api/v1/users")
      .then((d) => setUsers(d.users))
      .catch((e) => toast.error((e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = users.filter(
    (u) =>
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.department.toLowerCase().includes(search.toLowerCase()),
  );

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
            placeholder="Search by name, email, or department"
            className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
          {loading ? "Loading…" : `${filtered.length} of ${users.length}`}
        </div>
      </div>

      <Panel title="Monitored Users" badge={`${users.length}`} icon={<UsersIcon className="w-3.5 h-3.5" />}>
        {loading ? (
          <table className="w-full">
            <tbody>
              {Array.from({ length: 6 }).map((_, i) => (
                <TableRowSkeleton key={i} cols={6} />
              ))}
            </tbody>
          </table>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<UsersIcon className="w-6 h-6" />}
            title="No users found"
            description="Try a different search term."
          />
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-left min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-200">
                  {["User", "Department", "Role", "Risk", "Incidents", "Last Incident", "Status"].map((h) => (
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
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-semibold">
                          {u.username[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div className="text-[12px] font-semibold text-slate-700">{u.username}</div>
                          <div className="text-[10px] font-mono text-slate-400">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-[11px] text-slate-600">{u.department}</td>
                    <td className="py-3 px-5">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      <RiskBadge score={u.riskScore} />
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-600 tabular-nums">
                      {u.incidentCount}
                    </td>
                    <td className="py-3 px-5 text-[11px] font-mono text-slate-500">
                      {u.lastIncidentAt ? relativeTime(u.lastIncidentAt) : "—"}
                    </td>
                    <td className="py-3 px-5">
                      <StatusDot status={u.status} />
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
