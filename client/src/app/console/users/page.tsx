"use client";

import { useEffect, useState } from "react";
import { Search, UserPlus, AlertTriangle, X, Copy, Check } from "lucide-react";
import { toast } from "sonner";

import { sentinelFetch } from "../_lib/api";
import { secureFetch } from "@/lib/api";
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

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("analyst");
  const [inviteDept, setInviteDept] = useState("Security");
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    try {
      const data = await sentinelFetch<{ users: UserRow[] }>("/users");
      setUsers(data.users ?? []);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await secureFetch<{ inviteLink?: string; invite_url?: string; url?: string; token?: string; invitation?: { inviteLink?: string; token?: string } }>("/api/v1/invitations", {
        method: "POST",
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          department: inviteDept.trim() || "General",
        }),
      });
      const link =
        res.inviteLink ||
        res.invite_url ||
        res.url ||
        res.invitation?.inviteLink ||
        (res.token || res.invitation?.token
          ? `${typeof window !== "undefined" ? window.location.origin : ""}/signup?invite=${res.token || res.invitation?.token}`
          : `${typeof window !== "undefined" ? window.location.origin : ""}/signup?email=${encodeURIComponent(inviteEmail.trim())}`);
      setInviteLink(link);
      toast.success(`Invitation created for ${inviteEmail.trim()}`);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create invitation");
    } finally {
      setInviting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast.success("Invite link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const resetInviteModal = () => {
    setInviteOpen(false);
    setInviteEmail("");
    setInviteRole("analyst");
    setInviteDept("Security");
    setInviteLink(null);
    setCopied(false);
  };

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
            <PrimaryButton onClick={() => setInviteOpen(true)}><UserPlus size={16} /> Invite</PrimaryButton>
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
            <tbody className="divide-y divide-[var(--tac-outline-variant)]/40 tac-body-md">
              {loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-[var(--tac-on-surface-variant)]">Loading…</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-[var(--tac-on-surface-variant)]">No users match.</td></tr>
              )}
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--tac-surface-container-high)]/50 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-[var(--tac-primary)]/15 text-[var(--tac-primary)] flex items-center justify-center text-xs font-bold uppercase shrink-0">
                        {u.username.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--tac-on-surface)] truncate">{u.username}</div>
                        <div className="tac-body-sm tac-mono text-[var(--tac-on-surface-variant)] truncate">{u.email}</div>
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

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={resetInviteModal} />
          <div className="relative tac-card w-full max-w-md p-6 shadow-2xl space-y-4 bg-[var(--tac-surface)] border border-[var(--tac-outline-variant)] rounded-xl">
            <div className="flex items-center justify-between border-b border-[var(--tac-outline-variant)] pb-3">
              <h4 className="tac-h3 flex items-center gap-2">
                <UserPlus size={16} className="text-[var(--tac-primary)]" /> Invite User
              </h4>
              <button type="button" onClick={resetInviteModal} className="text-[var(--tac-on-surface-variant)] hover:text-[var(--tac-on-surface)]">
                <X size={16} />
              </button>
            </div>

            {inviteLink ? (
              <div className="space-y-4">
                <p className="tac-body-sm text-[var(--tac-on-surface-variant)]">
                  Invitation generated for <strong className="text-[var(--tac-on-surface)]">{inviteEmail}</strong>. Share this link securely:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={inviteLink}
                    className="flex-1 bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-xs tac-mono text-[var(--tac-on-surface)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="px-3 py-2 rounded bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="flex justify-end pt-2">
                  <GhostButton onClick={resetInviteModal}>Done</GhostButton>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="space-y-3">
                <div>
                  <label className="block tac-label-caps mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="analyst@company.com"
                    className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block tac-label-caps mb-1">Role</label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                    >
                      <option value="admin">Admin</option>
                      <option value="manager">Manager</option>
                      <option value="analyst">Analyst</option>
                      <option value="employee">Employee</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block tac-label-caps mb-1">Department</label>
                    <input
                      type="text"
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                      placeholder="Security"
                      className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] rounded px-3 py-2 text-sm text-[var(--tac-on-surface)] outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--tac-outline-variant)]">
                  <GhostButton onClick={resetInviteModal}>Cancel</GhostButton>
                  <button
                    type="submit"
                    disabled={inviting}
                    className="bg-[var(--tac-primary)] text-[var(--tac-on-primary)] text-sm font-semibold px-4 py-2 rounded hover:bg-[var(--tac-primary-action)] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {inviting ? "Creating..." : "Send Invite"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
