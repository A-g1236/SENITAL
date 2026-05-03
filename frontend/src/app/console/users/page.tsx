"use client";

import { useEffect, useState } from "react";
import { Search, UserPlus, Users as UsersIcon, AlertTriangle } from "lucide-react";

import { sentinelFetch } from "../_lib/api";
import { PageHeader, GhostButton, PrimaryButton } from "../_components/PageHeader";
import { relativeTime } from "../_lib/format";

interface UserRow {
  id: string;
  username: string;
  email: string;
  department?: string;
  role?: string;
  riskScore?: number;
  incidentCount?: number;
  lastIncidentAt?: string;
  status?: string;
}

function riskTone(score: number) {
  if (score >= 80) return "text-[var(--tac-error)]";
  if (score >= 60) return "text-[var(--tac-tertiary)]";
  if (score >= 40) return "text-[var(--tac-primary)]";
  return "text-[var(--tac-on-surface-variant)]";
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = async () => {
    try {
      const data = await sentinelFetch<{ users: UserRow[] }>("/users");
      setUsers(data.users ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load users");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const filtered = users.filter((u) =>
    !search ? true : `${u.username} ${u.email} ${u.department ?? ""}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader
        title="Users"
        badge={`${users.length} total`}
        description="People connected to the secure perimeter, with risk and incident posture."
        actions={
          <>
            <GhostButton onClick={load}>Refresh</GhostButton>
            <PrimaryButton><UserPlus size={16} /> Invite</PrimaryButton>
          </>
        }
      />

      {error && (
        <div className="tac-card p-3 border-[var(--tac-error)] flex items-center gap-2 text-[var(--tac-error)] tac-body-sm">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <div className="tac-card p-3 flex items-center gap-3">
        <Search size={14} className="text-[var(--tac-outline)] ml-2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter users…"
          className="bg-transparent flex-1 outline-none tac-body-md text-[var(--tac-on-surface)] placeholder:text-[var(--tac-outline)]"
        />
        <span className="tac-body-sm text-[var(--tac-on-surface-variant)] mr-2">{filtered.length} match</span>
      </div>

      <div className="tac-card overflow-hidden flex-1">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[var(--tac-surface-container-low)] border-b border-[var(--tac-outline-variant)]">
              <tr>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">User</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">Department</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)]">Role</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)] text-right">Risk</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)] text-right">Incidents</th>
                <th className="py-3 px-4 tac-label-caps text-[var(--tac-on-surface-variant)] text-right">Last incident</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 tac-body-md">
              {loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-[var(--tac-on-surface-variant)]">Loading…</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-[var(--tac-on-surface-variant)]">No users match.</td></tr>
              )}
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-[var(--tac-primary)]/15 text-[var(--tac-primary)] flex items-center justify-center text-xs font-bold uppercase">
                        {u.username.slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-medium text-[var(--tac-on-surface)]">{u.username}</div>
                        <div className="tac-body-sm tac-mono text-[var(--tac-on-surface-variant)]">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-[var(--tac-on-surface-variant)]">{u.department ?? "—"}</td>
                  <td className="py-2.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-[var(--tac-surface-container-highest)] text-[var(--tac-on-surface-variant)] text-xs">{u.role ?? "—"}</span>
                  </td>
                  <td className={`py-2.5 px-4 text-right tac-mono ${riskTone(u.riskScore ?? 0)}`}>{u.riskScore ?? 0}</td>
                  <td className="py-2.5 px-4 text-right tac-mono">{u.incidentCount ?? 0}</td>
                  <td className="py-2.5 px-4 text-right text-[var(--tac-on-surface-variant)]">{relativeTime(u.lastIncidentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
