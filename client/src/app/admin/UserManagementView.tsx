"use client";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Plus, Trash2, X, Search, Shield, ShieldCheck, ShieldOff,
  UserPlus, Mail, Lock, Unlock, Settings2, ChevronDown, ChevronRight,
  ToggleLeft, ToggleRight, Eye, Pencil, Check, AlertTriangle, Users2,
  Building2, Fingerprint,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, EmptyState, Skeleton } from "./components";
import { apiFetch } from "../../lib/shared-types";

// Types
type Role = "org_owner" | "admin" | "manager" | "analyst" | "employee" | "viewer";
type AuthMethod = "email" | "microsoft" | "google" | "okta" | "saml";

interface UserPermissions {
  canAccessChat: boolean; canViewAuditLogs: boolean; canManageKeys: boolean;
  canKillModels: boolean; canManageUsers: boolean; canConfigurePrivateLLM: boolean;
  canExportData: boolean; maxDailyRequests: number; allowedModels: string[];
  redactionLevel: "strict" | "standard" | "relaxed"; dataRetentionDays: number;
}

interface UserDTO {
  id: string; email: string; displayName: string; role: Role; authMethod: AuthMethod;
  department: string; status: "active" | "suspended" | "invited";
  permissions: UserPermissions; createdAt: string; lastLogin: string | null;
  mfaEnabled: boolean; avatar: string;
}

const ROLE_MAP: Record<Role, { label: string; color: string; bg: string }> = {
  org_owner: { label: "Owner", color: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/20" },
  admin: { label: "Admin", color: "text-rose-400", bg: "bg-rose-500/10 border-rose-500/20" },
  manager: { label: "Manager", color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/20" },
  analyst: { label: "Analyst", color: "text-purple-400", bg: "bg-purple-500/10 border-purple-500/20" },
  employee: { label: "Employee", color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20" },
  viewer: { label: "Viewer", color: "text-slate-500", bg: "bg-slate-100 border-slate-200" },
};

const STATUS_MAP: Record<string, { color: string; dot: string }> = {
  active: { color: "text-emerald-400", dot: "bg-emerald-500" },
  suspended: { color: "text-rose-400", dot: "bg-rose-500" },
  invited: { color: "text-amber-400", dot: "bg-amber-500" },
};

const PERM_LABELS: { key: keyof UserPermissions; label: string; desc: string }[] = [
  { key: "canAccessChat", label: "Chat Access", desc: "Can use the secure AI chat interface" },
  { key: "canViewAuditLogs", label: "View Audit Logs", desc: "Can view security events and incident feed" },
  { key: "canManageKeys", label: "Manage API Keys", desc: "Can add, revoke, and delete provider API keys" },
  { key: "canKillModels", label: "Kill Switch Access", desc: "Can toggle model kill switches" },
  { key: "canManageUsers", label: "Manage Users", desc: "Can add, edit, and remove other users" },
  { key: "canConfigurePrivateLLM", label: "Configure Private LLMs", desc: "Can connect and manage local inference engines" },
  { key: "canExportData", label: "Export Data", desc: "Can export audit logs and analytics reports" },
];

export default function UserManagementView({ users, loading, onRefresh }: {
  users: UserDTO[]; loading: boolean; onRefresh: () => void;
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDTO | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const filtered = users.filter(u => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.department.toLowerCase().includes(q);
    }
    return true;
  });

  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const handleAdd = async (data: { email: string; role: Role; department: string }) => {
    try {
      const d = await apiFetch<{ token: string; invite_url: string; email: string }>("/api/v1/invitations", { method: "POST", body: JSON.stringify(data) });
      setInviteLink(d.invite_url);
      toast.success(`Invitation generated for ${d.email}`);
    } catch (e) { toast.error((e as Error).message); }
  };

  const handleUpdate = async (id: string, updates: Partial<UserDTO>) => {
    try {
      const d = await apiFetch<{ user: UserDTO; message: string }>("/api/v1/users", { method: "PATCH", body: JSON.stringify({ id, ...updates }) });
      toast.success(d.message); setEditingUser(null); onRefresh();
    } catch (e) { toast.error((e as Error).message); }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      await apiFetch(`/api/v1/users?id=${id}`, { method: "DELETE" });
      toast.success(`${name} removed`); onRefresh();
    } catch (e) { toast.error((e as Error).message); }
  };

  const handleSuspend = async (u: UserDTO) => {
    const newStatus = u.status === "suspended" ? "active" : "suspended";
    await handleUpdate(u.id, { status: newStatus });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
          <Users2 className="w-3.5 h-3.5" />
          {loading ? "Loading..." : `${users.length} User${users.length !== 1 ? "s" : ""} · ${users.filter(u => u.status === "active").length} Active`}
        </div>
        <button onClick={() => { setInviteLink(null); setShowAddModal(true); }} className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500/20 transition-all">
          <UserPlus className="w-3.5 h-3.5" />Invite User
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search users..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-9 py-2 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300" />
        </div>
        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
          {["all", ...Object.keys(ROLE_MAP)].map(r => (
            <button key={r} onClick={() => setRoleFilter(r)} className={cn("px-2.5 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
              roleFilter === r ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-500"
            )}>{r === "all" ? "All" : ROLE_MAP[r as Role]?.label || r}</button>
          ))}
        </div>
      </div>

      {/* User List */}
      <Panel title="Team Members" badge={`${filtered.length}`} icon={<Users2 className="w-3.5 h-3.5" />}>
        {loading ? (
          <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<UserPlus className="w-6 h-6" />} title={users.length === 0 ? "No Users Yet" : "No Matching Users"} description={users.length === 0 ? "Invite your first team member to start using the secure AI gateway." : "Try adjusting your search or role filter."} />
        ) : (
          <div className="space-y-2">
            {filtered.map(u => (
              <div key={u.id} className="flex items-center gap-4 px-4 py-3 rounded-lg border border-slate-200/50 hover:border-slate-300 hover:bg-slate-50/30 transition-all group">
                {/* Avatar */}
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0" style={{ backgroundColor: u.avatar }}>
                  {u.displayName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-slate-800 truncate">{u.displayName}</span>
                    <span className={cn("text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider", ROLE_MAP[u.role]?.bg)}>{ROLE_MAP[u.role]?.label}</span>
                    {u.mfaEnabled && <Fingerprint className="w-3 h-3 text-emerald-500" />}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-[11px] font-mono text-slate-400 truncate">{u.email}</span>
                    {u.department && <><span className="text-slate-300">·</span><span className="text-[11px] text-slate-400 flex items-center gap-1"><Building2 className="w-3 h-3" />{u.department}</span></>}
                  </div>
                </div>
                {/* Status */}
                <div className={cn("flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider", STATUS_MAP[u.status]?.color)}>
                  <div className={cn("w-1.5 h-1.5 rounded-full", STATUS_MAP[u.status]?.dot)} />{u.status}
                </div>
                {/* Actions */}
                <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => setEditingUser(u)} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all" title="Configure"><Settings2 className="w-3.5 h-3.5" /></button>
                  <button onClick={() => handleSuspend(u)} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-amber-400 transition-all" title={u.status === "suspended" ? "Activate" : "Suspend"}>
                    {u.status === "suspended" ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => handleDelete(u.id, u.displayName)} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-rose-400 transition-all" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Modals */}
      <AnimatePresence>
        {showAddModal && <AddUserModal inviteLink={inviteLink} onClose={() => { setShowAddModal(false); onRefresh(); }} onAdd={handleAdd} />}
        {editingUser && <EditUserModal user={editingUser} onClose={() => setEditingUser(null)} onSave={(updates) => handleUpdate(editingUser.id, updates)} />}
      </AnimatePresence>
    </motion.div>
  );
}

// ═══════ ADD USER MODAL ═══════
function AddUserModal({ onClose, onAdd, inviteLink }: { onClose: () => void; onAdd: (d: { email: string; role: Role; department: string }) => void; inviteLink: string | null }) {
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [role, setRole] = useState<Role>("employee");
  const [dept, setDept] = useState(""); const [auth, setAuth] = useState<AuthMethod>("email"); const [sub, setSub] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!email) { toast.error("Email required"); return; }
    setSub(true); await onAdd({ email, role, department: dept }); setSub(false);
  };

  const copyLink = () => {
    if (inviteLink) {
      navigator.clipboard.writeText(inviteLink);
      toast.success("Link copied to clipboard");
    }
  };

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
        <div><div className="text-sm font-bold text-slate-800">Invite User</div><div className="text-[10px] text-slate-400">They&apos;ll receive an invitation email.</div></div>
        <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
      </div>
      
      {inviteLink ? (
        <div className="p-6 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3 pb-2">
            <div className="w-12 h-12 bg-emerald-500/10 rounded-full flex items-center justify-center">
              <Check className="w-6 h-6 text-emerald-500" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800">Invitation Ready</h3>
              <p className="text-[11px] text-slate-500">Share this link with the user to let them join your organization.</p>
            </div>
          </div>
          
          <div className="relative group">
            <input 
              readOnly 
              value={inviteLink} 
              className="w-full bg-white border border-slate-200 rounded-lg pl-4 pr-12 py-3 text-[11px] font-mono text-slate-500 outline-none"
            />
            <button 
              onClick={copyLink}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 hover:bg-slate-100 rounded-md text-slate-500 hover:text-slate-800 transition-all"
            >
              <Plus className="w-4 h-4 rotate-45" /> {/* Use a different icon or just Plus for now */}
            </button>
          </div>
          
          <button 
            onClick={onClose}
            className="w-full px-4 py-3 bg-slate-100 text-slate-800 rounded-lg text-[11px] font-bold hover:bg-slate-300 transition-all"
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <Field label="Email" value={email} onChange={setEmail} placeholder="jane@company.com" type="email" />
            <Field label="Department" value={dept} onChange={setDept} placeholder="Engineering" />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Role</label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(ROLE_MAP) as Role[]).map(r => (
                <button key={r} type="button" onClick={() => setRole(r)} className={cn("px-3 py-2 rounded-lg text-left border transition-all",
                  role === r ? "bg-slate-100 border-slate-300" : "border-slate-200 hover:border-slate-300"
                )}>
                  <div className={cn("text-[11px] font-bold", ROLE_MAP[r].color)}>{ROLE_MAP[r].label}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:border-slate-300">Cancel</button>
            <button type="submit" disabled={sub} className="flex-1 px-4 py-2.5 bg-emerald-500 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-400 disabled:opacity-50">{sub ? "Generating..." : "Generate Invite"}</button>
          </div>
        </form>
      )}
    </Overlay>
  );
}

// ═══════ EDIT / CONFIGURE USER MODAL ═══════
function EditUserModal({ user, onClose, onSave }: { user: UserDTO; onClose: () => void; onSave: (u: Partial<UserDTO>) => void }) {
  const [role, setRole] = useState<Role>(user.role);
  const [dept, setDept] = useState(user.department);
  const [mfa, setMfa] = useState(user.mfaEnabled);
  const [perms, setPerms] = useState<UserPermissions>({ ...user.permissions });
  const [maxReq, setMaxReq] = useState(user.permissions.maxDailyRequests);
  const [redaction, setRedaction] = useState(user.permissions.redactionLevel);
  const [retention, setRetention] = useState(user.permissions.dataRetentionDays);
  const [sub, setSub] = useState(false);
  const [section, setSection] = useState<"general" | "permissions" | "limits">("general");

  const togglePerm = (key: keyof UserPermissions) => {
    setPerms(p => ({ ...p, [key]: !p[key] }));
  };

  const save = async () => {
    setSub(true);
    await onSave({ role, department: dept, mfaEnabled: mfa, permissions: { ...perms, maxDailyRequests: maxReq, redactionLevel: redaction, dataRetentionDays: retention } });
    setSub(false);
  };

  return (
    <Overlay onClose={onClose} wide>
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold text-white" style={{ backgroundColor: user.avatar }}>
            {user.displayName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
          </div>
          <div><div className="text-sm font-bold text-slate-800">{user.displayName}</div><div className="text-[10px] font-mono text-slate-400">{user.email}</div></div>
        </div>
        <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        {([["general", "General"], ["permissions", "Permissions"], ["limits", "Limits & Policies"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setSection(id)} className={cn("px-5 py-3 text-[11px] font-bold uppercase tracking-wider transition-all border-b-2",
            section === id ? "text-slate-800 border-emerald-500" : "text-slate-400 border-transparent hover:text-slate-500"
          )}>{label}</button>
        ))}
      </div>

      <div className="p-6 space-y-5 max-h-[60vh] overflow-y-auto">
        {section === "general" && (
          <>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Role</label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(ROLE_MAP) as Role[]).map(r => (
                  <button key={r} type="button" onClick={() => setRole(r)} className={cn("px-3 py-2 rounded-lg text-left border transition-all",
                    role === r ? "bg-slate-100 border-slate-300" : "border-slate-200 hover:border-slate-300"
                  )}><div className={cn("text-[11px] font-bold", ROLE_MAP[r].color)}>{ROLE_MAP[r].label}</div></button>
                ))}
              </div>
            </div>
            <Field label="Department" value={dept} onChange={setDept} placeholder="Engineering" />
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50/50 border border-slate-200 rounded-lg">
              <div><div className="text-[12px] font-semibold text-slate-700">Multi-Factor Authentication</div><div className="text-[10px] text-slate-400">Require MFA for this user&apos;s login</div></div>
              <Toggle enabled={mfa} onToggle={() => setMfa(!mfa)} />
            </div>
          </>
        )}

        {section === "permissions" && (
          <div className="space-y-2">
            {PERM_LABELS.map(p => (
              <div key={p.key} className="flex items-center justify-between px-4 py-3 bg-slate-50/50 border border-slate-200 rounded-lg hover:border-slate-300 transition-all">
                <div><div className="text-[12px] font-semibold text-slate-700">{p.label}</div><div className="text-[10px] text-slate-400">{p.desc}</div></div>
                <Toggle enabled={perms[p.key] as boolean} onToggle={() => togglePerm(p.key)} />
              </div>
            ))}
          </div>
        )}

        {section === "limits" && (
          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Max Daily Requests</label>
              <input type="number" value={maxReq} onChange={e => setMaxReq(+e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums" />
              <p className="text-[10px] text-slate-300 mt-1">Set to -1 for unlimited.</p>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Redaction Level</label>
              <div className="grid grid-cols-3 gap-2">
                {(["strict", "standard", "relaxed"] as const).map(l => (
                  <button key={l} type="button" onClick={() => setRedaction(l)} className={cn("px-3 py-2.5 rounded-lg border text-center transition-all",
                    redaction === l ? "bg-slate-100 border-slate-300" : "border-slate-200 hover:border-slate-300"
                  )}>
                    <div className={cn("text-[11px] font-bold capitalize", l === "strict" ? "text-rose-400" : l === "standard" ? "text-amber-400" : "text-emerald-400")}>{l}</div>
                    <div className="text-[9px] text-slate-400 mt-0.5">{l === "strict" ? "All PII redacted" : l === "standard" ? "Balanced" : "Minimal redaction"}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Data Retention (days)</label>
              <input type="number" value={retention} onChange={e => setRetention(+e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums" />
              <p className="text-[10px] text-slate-300 mt-1">How long to retain audit logs for this user. 0 = no retention.</p>
            </div>
          </div>
        )}
      </div>

      <div className="px-6 py-4 border-t border-slate-200 flex gap-3">
        <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:border-slate-300">Cancel</button>
        <button onClick={save} disabled={sub} className="flex-1 px-4 py-2.5 bg-emerald-500 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-400 disabled:opacity-50">{sub ? "Saving..." : "Save Changes"}</button>
      </div>
    </Overlay>
  );
}

// ═══════ HELPERS ═══════
function Overlay({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} onClick={e => e.stopPropagation()} className={cn("w-full bg-slate-50 border border-slate-200 rounded-xl shadow-2xl overflow-hidden", wide ? "max-w-lg" : "max-w-md")}>
        {children}
      </motion.div>
    </motion.div>
  );
}

function Field({ label, value, onChange, placeholder, type }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; type?: string }) {
  return (
    <div>
      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">{label}</label>
      <input type={type || "text"} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300 transition-colors" />
    </div>
  );
}

function Toggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} className={cn("w-10 h-5.5 rounded-full p-0.5 flex items-center transition-all",
      enabled ? "bg-emerald-500/20 border border-emerald-500/30" : "bg-slate-100 border border-slate-300"
    )}>
      <div className={cn("w-4 h-4 rounded-full transition-all", enabled ? "bg-emerald-500 translate-x-[18px]" : "bg-slate-300 translate-x-0")} />
    </button>
  );
}
