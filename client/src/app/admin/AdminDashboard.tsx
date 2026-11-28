"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Shield, ShieldCheck, ShieldAlert, ShieldOff,
  Key, KeyRound, Plus, Trash2, Copy, Check,
  Activity, Zap, DollarSign, AlertTriangle,
  Power, PowerOff, Lock,
  Terminal, RefreshCw, ArrowLeft, Search, X,
  Cpu, Database, Radio, Server, BarChart3, HardDrive, Users, FileText, Scale,
  Monitor as MonitorIcon, ScrollText, Crosshair, Menu, MessageSquare, LayoutGrid,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { Toaster, toast } from "sonner";
import { ViewName, ApiKeyDTO, SecurityEventDTO, ModelDTO, PrivateLLMDTO, StatsDTO, UserDTO, apiFetch } from "../../lib/shared-types";
import { Skeleton, StatSkeleton, TableRowSkeleton, EmptyState, Panel, StatCard, RiskBadge } from "./components";
import PrivateLLMView from "./PrivateLLMView";
import UserManagementView from "./UserManagementView";
import CostAnalyticsView from "./CostAnalyticsView";
import ComplianceView from "./ComplianceView";
import DlpPoliciesView from "./DlpPoliciesView";
import SentinelIncidentsView from "./sentinel/SentinelIncidentsView";
import SentinelEndpointsView from "./sentinel/SentinelEndpointsView";
import SentinelPoliciesView from "./sentinel/SentinelPoliciesView";
import ShadowAIBlockerView from "./sentinel/ShadowAIBlockerView";
import SentinelForensicsView from "./sentinel/SentinelForensicsView";
import SentinelReportsView from "./sentinel/SentinelReportsView";
import ThreatIntelligenceView from "./sentinel/ThreatIntelligenceView";
import { useSecurityEvents } from "@/hooks/useSecurityEvents";
import { useAuth } from "@/lib/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";

// ═══════════════════════════════════════════════
// UI COMPONENTS — SHARED
// ═══════════════════════════════════════════════

function TimeDisplay({ date }: { date: string | Date }) {
  const formatted = React.useMemo(
    () => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    [date]
  );
  return <span className="tabular-nums" suppressHydrationWarning>{formatted || "--:--"}</span>;
}

function FullTimeDisplay({ date }: { date: string | Date }) {
  const formatted = React.useMemo(
    () => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    [date]
  );
  return <span className="tabular-nums" suppressHydrationWarning>{formatted || "--:--:--"}</span>;
}

// ═══════════════════════════════════════════════
// ADMIN DASHBOARD — MAIN EXPORT
// ═══════════════════════════════════════════════

export function AdminDashboard() {
  const router = useRouter();
  const { session: authSession, loading: authLoading, isAdmin, logout } = useAuth();
  const [activeView, setActiveView] = useState<ViewName>("overview");
  const [stats, setStats] = useState<StatsDTO | null>(null);
  const { events, loading: loadingEvents } = useSecurityEvents(3000); // Poll every 3 seconds
  const [apiKeys, setApiKeys] = useState<ApiKeyDTO[]>([]);
  const [models, setModels] = useState<ModelDTO[]>([]);
  const [privateLLMs, setPrivateLLMs] = useState<PrivateLLMDTO[]>([]);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [loadingModels, setLoadingModels] = useState(true);
  const [loadingLLMs, setLoadingLLMs] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [showAddKeyModal, setShowAddKeyModal] = useState(false);
  const [showAddModelModal, setShowAddModelModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState("all");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Redirect non-admin users
  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.push("/");
    }
  }, [authLoading, isAdmin, router]);

  // Individual fetchers
  const fetchStats = useCallback(async () => { try { const d = await apiFetch<StatsDTO>("/api/v1/stats"); setStats(d); } catch {} finally { setLoadingStats(false); } }, []);
  const fetchKeys = useCallback(async () => { try { const d = await apiFetch<{keys:ApiKeyDTO[]}>("/api/v1/keys"); setApiKeys(d.keys); } catch {} finally { setLoadingKeys(false); } }, []);
  const fetchModels = useCallback(async () => { try { const d = await apiFetch<{models:ModelDTO[]}>("/api/v1/models"); setModels(d.models); } catch {} finally { setLoadingModels(false); } }, []);
  const fetchLLMs = useCallback(async () => { try { const d = await apiFetch<{llms:PrivateLLMDTO[]}>("/api/v1/private-llms"); setPrivateLLMs(d.llms); } catch {} finally { setLoadingLLMs(false); } }, []);
  const fetchUsers = useCallback(async () => { try { const d = await apiFetch<{users:UserDTO[]}>("/api/v1/users"); setUsers(d.users); } catch {} finally { setLoadingUsers(false); } }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchStats();
      void fetchKeys();
      void fetchModels();
      void fetchLLMs();
      void fetchUsers();
    });
    return () => cancelAnimationFrame(id);
  }, [fetchStats, fetchKeys, fetchModels, fetchLLMs, fetchUsers]);

  // CRUD handlers
  const handleAddKey = async (provider: string, key: string, label: string) => {
    try { const d = await apiFetch<{key:ApiKeyDTO}>("/api/v1/keys", { method: "POST", body: JSON.stringify({ provider, key, label }) }); setApiKeys(p => [d.key, ...p]); setShowAddKeyModal(false); toast.success("API Key Registered"); } catch (e) { toast.error((e as Error).message); }
  };
  const handleRevokeKey = async (id: string) => {
    try { const d = await apiFetch<{key:ApiKeyDTO}>("/api/v1/keys", { method: "PATCH", body: JSON.stringify({ id, action: "revoke" }) }); setApiKeys(p => p.map(k => k.id === id ? d.key : k)); toast.warning("Key Revoked"); } catch (e) { toast.error((e as Error).message); }
  };
  const handleDeleteKey = async (id: string) => {
    try { await apiFetch(`/api/v1/keys?id=${id}`, { method: "DELETE" }); setApiKeys(p => p.filter(k => k.id !== id)); toast.success("Key Deleted"); } catch (e) { toast.error((e as Error).message); }
  };
  const handleToggleModel = async (id: string) => {
    try { const d = await apiFetch<{model:ModelDTO;message:string}>("/api/v1/models", { method: "PATCH", body: JSON.stringify({ id }) }); setModels(p => p.map(m => m.id === id ? d.model : m)); toast(d.message, { icon: d.model.status === "active" ? "🟢" : "🔴" }); } catch (e) { toast.error((e as Error).message); }
  };
  const handleAddModel = async (data: { name: string; provider: string; type: "cloud" | "local"; endpoint?: string; costPer1k?: number; color?: string }) => {
    try { const d = await apiFetch<{model:ModelDTO;message:string}>("/api/v1/models", { method: "POST", body: JSON.stringify(data) }); setModels(p => [...p, d.model]); setShowAddModelModal(false); toast.success(d.message); } catch (e) { toast.error((e as Error).message); }
  };
  const handleDeleteModel = async (id: string) => {
    try { await apiFetch(`/api/v1/models?id=${id}`, { method: "DELETE" }); setModels(p => p.filter(m => m.id !== id)); toast.success("Model Removed"); } catch (e) { toast.error((e as Error).message); }
  };

  const filteredEvents = events.filter(e => {
    if (riskFilter !== "all" && e.riskLevel !== riskFilter) return false;
    if (searchQuery && !e.action.toLowerCase().includes(searchQuery.toLowerCase()) && !(e.prompt || e.originalEntity).toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const NAV: { view: ViewName; icon: React.ReactNode; label: string; badge?: number; section?: string }[] = [
    { view: "overview", icon: <BarChart3 className="w-4 h-4" />, label: "Overview" },
    { view: "vault", icon: <KeyRound className="w-4 h-4" />, label: "API Key Vault", badge: apiKeys.filter(k => k.status === "active").length },
    { view: "feed", icon: <Radio className="w-4 h-4" />, label: "Security Feed", badge: events.length },
    { view: "models", icon: <Cpu className="w-4 h-4" />, label: "Model Registry" },
    { view: "private-llm", icon: <HardDrive className="w-4 h-4" />, label: "Private LLMs", badge: privateLLMs.length },
    { view: "users", icon: <Users className="w-4 h-4" />, label: "User Management", badge: users.length },
    { view: "cost-analytics", icon: <DollarSign className="w-4 h-4" />, label: "Cost Analytics" },
    { view: "compliance", icon: <Scale className="w-4 h-4" />, label: "Compliance & ROI" },
    { view: "dlp-policies", icon: <ShieldCheck className="w-4 h-4" />, label: "Custom DLP Policies" },
    // ── Sentinel module — endpoint DLP ─────────────────────────────────
    { view: "sentinel-incidents", icon: <AlertTriangle className="w-4 h-4" />, label: "Endpoint Incidents", section: "Sentinel" },
    { view: "sentinel-endpoints", icon: <MonitorIcon className="w-4 h-4" />, label: "Sentinel Agents" },
    { view: "sentinel-policies", icon: <ScrollText className="w-4 h-4" />, label: "Detection Policies" },
    { view: "shadow-ai", icon: <ShieldOff className="w-4 h-4" />, label: "Shadow AI Blocker" },
    { view: "sentinel-forensics", icon: <Crosshair className="w-4 h-4" />, label: "Forensics" },
    { view: "sentinel-reports", icon: <FileText className="w-4 h-4" />, label: "Reports" },
    { view: "threat-intel", icon: <ShieldAlert className="w-4 h-4" />, label: "Threat Intelligence" },
  ];

  const initials = (authSession?.email?.[0] ?? "?").toUpperCase();
  const userLabel = authSession?.email?.split("@")[0] ?? "User";
  const orgLabel = authSession?.orgName ?? "Organization";

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
      <Toaster position="top-right" toastOptions={{ style: { fontSize: "12px" } }} />

      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* ── LEFT SIDEBAR — REAL NAVIGATION ── */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0",
        mobileNavOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20 shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">SENITAL</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{orgLabel}</div>
            </div>
          </div>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV.map(({ view, icon, label, badge, section }) => {
            const isActive = activeView === view;
            return (
              <React.Fragment key={view}>
                {section && (
                  <div className="px-3 pt-4 pb-1 text-[9px] font-bold tracking-[0.18em] uppercase text-slate-400 dark:text-slate-500">
                    {section}
                  </div>
                )}
                <button
                  onClick={() => {
                    setActiveView(view);
                    setMobileNavOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm shadow-primary/15"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <span className={cn(isActive ? "text-primary-foreground" : "text-slate-400 dark:text-slate-500")}>{icon}</span>
                  <span className="flex-1 truncate">{label}</span>
                  {typeof badge === "number" && badge > 0 && (
                    <span className={cn(
                      "text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums",
                      isActive ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    )}>
                      {badge}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-3">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{userLabel}</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate capitalize">{authSession?.role?.replace("_", " ") ?? "user"}</div>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between px-4 lg:px-6 flex-shrink-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">{
              activeView === "overview" ? "Security Overview"
              : activeView === "vault" ? "API Key Vault"
              : activeView === "feed" ? "Live Security Feed"
              : activeView === "models" ? "Model Registry"
              : activeView === "private-llm" ? "Private LLMs"
              : activeView === "users" ? "User Management"
              : activeView === "cost-analytics" ? "Cost Analytics"
              : activeView === "compliance" ? "Compliance & ROI"
              : activeView === "dlp-policies" ? "Custom DLP Policies"
              : activeView === "sentinel-incidents" ? "Sentinel · Endpoint Incidents"
              : activeView === "sentinel-endpoints" ? "Sentinel · Agents"
              : activeView === "sentinel-policies" ? "Sentinel · Detection Policies"
              : activeView === "shadow-ai" ? "Sentinel · Shadow AI Blocker"
              : activeView === "sentinel-forensics" ? "Sentinel · Forensics"
              : activeView === "sentinel-reports" ? "Sentinel · Reports"
              : activeView === "threat-intel" ? "Threat Intelligence"
              : ""
            }</h1>
            <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800" />
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Operational</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/chat"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-primary" />
              AI Chat
            </Link>
            <Link
              href="/console"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-primary" />
              SOC Console
            </Link>
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider"><Lock className="w-3 h-3" />PQC-KEM</div>
            <ThemeToggle className="h-8 w-8 p-0" />
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6">
          {activeView === "overview" && <OverviewView key="o" stats={stats} events={events.slice(0,8)} models={models} loadingStats={loadingStats} loadingEvents={loadingEvents} loadingModels={loadingModels} />}
          {activeView === "vault" && <VaultView key="v" apiKeys={apiKeys} loading={loadingKeys} onRevoke={handleRevokeKey} onDelete={handleDeleteKey} onAddNew={() => setShowAddKeyModal(true)} />}
          {activeView === "feed" && <FeedView key="f" events={filteredEvents} loading={loadingEvents} searchQuery={searchQuery} onSearchChange={setSearchQuery} riskFilter={riskFilter} onRiskFilterChange={setRiskFilter} />}
          {activeView === "models" && <ModelsView key="m" models={models} loading={loadingModels} onToggle={handleToggleModel} onDelete={handleDeleteModel} onAddNew={() => setShowAddModelModal(true)} />}
          {activeView === "private-llm" && <PrivateLLMView key="p" llms={privateLLMs} loading={loadingLLMs} onRefresh={fetchLLMs} />}
          {activeView === "users" && <UserManagementView key="u" users={users} loading={loadingUsers} onRefresh={fetchUsers} />}
          {activeView === "cost-analytics" && <CostAnalyticsView key="ca" />}
          {activeView === "compliance" && <ComplianceView key="cr" />}
          {activeView === "dlp-policies" && <DlpPoliciesView key="dlp" />}
          {activeView === "sentinel-incidents" && <SentinelIncidentsView key="si" />}
          {activeView === "sentinel-endpoints" && <SentinelEndpointsView key="se" />}
          {activeView === "sentinel-policies" && <SentinelPoliciesView key="sp" />}
          {activeView === "shadow-ai" && <ShadowAIBlockerView key="sai" />}
          {activeView === "sentinel-forensics" && <SentinelForensicsView key="sf" />}
          {activeView === "sentinel-reports" && <SentinelReportsView key="sr" />}
          {activeView === "threat-intel" && <ThreatIntelligenceView key="ti" />}
        </div>
      </main>
      <AnimatePresence>
        {showAddKeyModal && <AddKeyModal onClose={() => setShowAddKeyModal(false)} onAdd={handleAddKey} />}
        {showAddModelModal && <AddModelModal onClose={() => setShowAddModelModal(false)} onAdd={handleAddModel} />}
      </AnimatePresence>
    </div>
  );
}

// ═══════ OVERVIEW ═══════
function OverviewView({ stats, events, models, loadingStats, loadingEvents, loadingModels }: { stats: StatsDTO|null; events: SecurityEventDTO[]; models: ModelDTO[]; loadingStats: boolean; loadingEvents: boolean; loadingModels: boolean }) {
  const s = stats || { scanned: 0, violations: 0, spend: 0, avgLatency: 0, bertLatency: 0, sparkline: [], estimatedSavings: 0, formattedSavings: "$0" };
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {loadingStats ? Array.from({length:5}).map((_,i) => <StatSkeleton key={i}/>) : (<>
          <StatCard icon={<Database className="w-4 h-4"/>} label="Scanned" value={s.scanned.toLocaleString()} trend={s.scanned > 0 ? "Active" : "No traffic yet"} trendDir="neutral" sparkData={s.sparkline} color="#10b981"/>
          <StatCard icon={<ShieldAlert className="w-4 h-4"/>} label="Violations" value={s.violations.toString()} trend={`${s.violations} today`} trendDir="neutral" sparkData={[]} color="#ef4444"/>
          <StatCard icon={<DollarSign className="w-4 h-4"/>} label="API Spend" value={`$${s.spend.toFixed(2)}`} trend="24h total" trendDir="neutral" sparkData={[]} color="#d97706"/>
          <StatCard icon={<Zap className="w-4 h-4"/>} label="Latency" value={s.avgLatency > 0 ? `${s.avgLatency}ms` : "—"} trend={s.bertLatency > 0 ? `BERT: ${s.bertLatency}ms` : "No data"} trendDir="neutral" sparkData={[]} color="#3b82f6"/>
          <StatCard icon={<Shield className="w-4 h-4"/>} label="Est. Fines Avoided" value={s.formattedSavings || "$0"} trend="regulatory exposure" trendDir="up" sparkData={[]} color="#a855f7"/>
        </>)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <Panel title="Recent Events" badge="LIVE" icon={<Activity className="w-3.5 h-3.5"/>}>
            {loadingEvents ? <div className="space-y-3">{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-12 w-full"/>)}</div> : events.length === 0 ? <EmptyState icon={<ShieldCheck className="w-6 h-6"/>} title="No Security Threats Detected" description="Your gateway is filtering traffic normally. Events will appear here when the redaction engine intercepts PII."/> : <div className="divide-y divide-slate-200 dark:divide-slate-800">{events.map(e => <div key={e.id} className="flex items-center gap-4 py-3 px-1"><div className="text-[10px] font-mono text-slate-400 w-16 tabular-nums"><TimeDisplay date={e.timestamp}/></div><RiskBadge level={e.riskLevel}/><div className="flex-1 min-w-0"><div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">{e.action}</div><div className="text-[10px] font-mono text-slate-400 truncate">{e.prompt || e.originalEntity}</div></div><div className="text-[10px] font-mono text-slate-400">{e.userId}</div></div>)}</div>}
          </Panel>
        </div>
        <div className="lg:col-span-4">
          <Panel title="Model Registry" badge={`${models.length}`} icon={<Server className="w-3.5 h-3.5"/>}>
            {loadingModels ? <div className="space-y-3">{Array.from({length:3}).map((_,i)=><Skeleton key={i} className="h-8 w-full"/>)}</div> : models.length === 0 ? <EmptyState icon={<Cpu className="w-6 h-6"/>} title="No Models" description="Add cloud or local models to start routing AI traffic."/> : <div className="space-y-3">{models.map(m => <div key={m.id} className="flex items-center justify-between"><div className="flex items-center gap-3"><div className={cn("w-2 h-2 rounded-full",m.status==="active"?"bg-emerald-500":"bg-slate-300 dark:bg-slate-700")}/><div><div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">{m.name}</div><div className="text-[10px] font-mono text-slate-400">{m.provider}</div></div></div><div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">{m.type}</div></div>)}</div>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ═══════ VAULT ═══════
function VaultView({ apiKeys, loading, onRevoke, onDelete, onAddNew }: { apiKeys: ApiKeyDTO[]; loading: boolean; onRevoke: (id:string)=>void; onDelete: (id:string)=>void; onAddNew: ()=>void }) {
  const [copied, setCopied] = useState<string|null>(null);
  const copyKey = (id: string, k: string) => { navigator.clipboard.writeText(k); setCopied(id); toast.info("Copied"); setTimeout(() => setCopied(null), 2000); };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-2"><Lock className="w-3.5 h-3.5"/>{loading?"Loading...":`${apiKeys.length} Keys · ${apiKeys.filter(k=>k.status==="active").length} Active`}</div>
        <button onClick={onAddNew} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500 transition-all cursor-pointer shadow-sm"><Plus className="w-3.5 h-3.5"/>Add Key</button>
      </div>
      <Panel title="Secure Vault" badge="ENCRYPTED" icon={<Key className="w-3.5 h-3.5"/>}>
        {loading ? <table className="w-full"><tbody>{Array.from({length:3}).map((_,i)=><TableRowSkeleton key={i}/>)}</tbody></table> : apiKeys.length === 0 ? <EmptyState icon={<KeyRound className="w-6 h-6"/>} title="No API Keys" description="Add your first API key to start routing requests through the secure gateway."/> : (
          <table className="w-full text-left"><thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Provider</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Label</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Key</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">{apiKeys.map(k => (
            <tr key={k.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <td className="py-3 pr-4"><span className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">{k.provider}</span></td>
              <td className="py-3 pr-4 text-[12px] font-semibold text-slate-700 dark:text-slate-200">{k.label}</td>
              <td className="py-3 pr-4"><div className="flex items-center gap-2"><code className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 tabular-nums">{k.maskedKey}</code><button onClick={()=>copyKey(k.id,k.maskedKey)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">{copied===k.id?<Check className="w-3.5 h-3.5 text-emerald-600"/>:<Copy className="w-3.5 h-3.5"/>}</button></div></td>
              <td className="py-3 pr-4"><span className={cn("flex items-center gap-1.5 text-[10px] font-bold uppercase",k.status==="active"?"text-emerald-600 dark:text-emerald-400":"text-rose-600 dark:text-rose-400")}><div className={cn("w-1.5 h-1.5 rounded-full",k.status==="active"?"bg-emerald-500":"bg-rose-500")}/>{k.status}</span></td>
              <td className="py-3 text-right"><div className="flex items-center justify-end gap-2">{k.status==="active"&&<button onClick={()=>onRevoke(k.id)} className="px-2 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 rounded text-[10px] font-bold hover:bg-amber-100 dark:hover:bg-amber-500/20 cursor-pointer"><ShieldOff className="w-3 h-3 inline mr-1"/>Revoke</button>}<button onClick={()=>onDelete(k.id)} className="px-2 py-1 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 rounded text-[10px] font-bold hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer"><Trash2 className="w-3 h-3 inline mr-1"/>Delete</button></div></td>
            </tr>))}</tbody></table>)}
      </Panel>
    </div>
  );
}

// ═══════ FEED ═══════
function FeedView({ events, loading, searchQuery, onSearchChange, riskFilter, onRiskFilterChange }: { events: SecurityEventDTO[]; loading: boolean; searchQuery: string; onSearchChange: (q:string)=>void; riskFilter: string; onRiskFilterChange: (f:string)=>void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-md"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400"/><input type="text" value={searchQuery} onChange={e=>onSearchChange(e.target.value)} placeholder="Search..." className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-9 py-2 text-[12px] text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-primary"/></div>
        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1">{["all","critical","high","medium","low"].map(l=><button key={l} onClick={()=>onRiskFilterChange(l)} className={cn("px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer",riskFilter===l?"bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white":"text-slate-400 hover:text-slate-600 dark:hover:text-slate-300")}>{l}</button>)}</div>
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400"><RefreshCw className="w-3 h-3 animate-spin text-emerald-500"/>Live</div>
      </div>
      <Panel title="Activity Stream" badge={`${events.length}`} icon={<Terminal className="w-3.5 h-3.5"/>}>
        {loading ? <table className="w-full"><tbody>{Array.from({length:6}).map((_,i)=><TableRowSkeleton key={i}/>)}</tbody></table> : events.length === 0 ? <EmptyState icon={<ShieldCheck className="w-6 h-6"/>} title="No Security Threats Detected" description="Your gateway is filtering traffic normally. All scanned prompts passed without violations."/> : (
          <table className="w-full text-left"><thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Time</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">User</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Risk</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Action</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Details</th><th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Model</th></tr></thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">{events.slice(0,25).map(e=><tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40"><td className="py-3 pr-4 text-[11px] font-mono text-slate-500 tabular-nums"><FullTimeDisplay date={e.timestamp}/></td><td className="py-3 pr-4 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">{e.userId}</td><td className="py-3 pr-4"><RiskBadge level={e.riskLevel}/></td><td className="py-3 pr-4 text-[11px] font-semibold text-slate-700 dark:text-slate-200">{e.action}</td><td className="py-3 pr-4 text-[11px] font-mono text-slate-500 dark:text-slate-400 max-w-[180px] truncate">{e.prompt || e.originalEntity}</td><td className="py-3 text-[11px] font-mono text-slate-400">{e.model}</td></tr>)}</tbody></table>)}
      </Panel>
    </div>
  );
}

// ═══════ MODELS ═══════
function ModelsView({ models, loading, onToggle, onDelete, onAddNew }: { models: ModelDTO[]; loading: boolean; onToggle: (id:string)=>void; onDelete: (id:string)=>void; onAddNew: ()=>void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{models.length} Models Registered</div>
        <button onClick={onAddNew} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500 cursor-pointer shadow-sm"><Plus className="w-3.5 h-3.5"/>Add Model</button>
      </div>
      <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg"><AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0"/><span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Kill switches are instant. Killing a model blocks all new requests immediately.</span></div>
      {loading ? <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{Array.from({length:4}).map((_,i)=><div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"><Skeleton className="h-20 w-full"/></div>)}</div> : models.length === 0 ? <Panel title="Model Registry" badge="EMPTY" icon={<Cpu className="w-3.5 h-3.5"/>}><EmptyState icon={<Server className="w-6 h-6"/>} title="No Models Configured" description="Add cloud models (OpenAI, Anthropic, Google) or local models to start routing AI traffic through the gateway."/></Panel> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{models.map(m => (
          <div key={m.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 group shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3"><div className="w-3 h-3 rounded-full" style={{backgroundColor:m.color,boxShadow:m.status==="active"?`0 0 10px ${m.color}60`:"none"}}/><div><div className="text-[13px] font-bold text-slate-800 dark:text-slate-100">{m.name}</div><div className="text-[10px] font-mono text-slate-400">{m.provider} · {m.type}</div></div></div>
              <div className="flex items-center gap-2">
                <button onClick={()=>onToggle(m.id)} className={cn("w-12 h-6 rounded-full p-0.5 flex items-center transition-all cursor-pointer",m.status==="active"?"bg-emerald-500/20 border border-emerald-500/30":"bg-rose-500/20 border border-rose-500/30")}><div className={cn("w-5 h-5 rounded-full transition-all flex items-center justify-center",m.status==="active"?"bg-emerald-500 translate-x-6":"bg-rose-500 translate-x-0")}>{m.status==="active"?<Power className="w-3 h-3 text-white"/>:<PowerOff className="w-3 h-3 text-white"/>}</div></button>
                <button onClick={()=>onDelete(m.id)} className="text-slate-400 hover:text-rose-500 transition-all cursor-pointer"><Trash2 className="w-4 h-4"/></button>
              </div>
            </div>
            {m.endpoint && <div className="text-[10px] font-mono text-slate-400 mb-3 truncate">{m.endpoint}</div>}
            <div className={cn("flex items-center gap-2 px-3 py-2 rounded-md text-[10px] font-bold uppercase tracking-widest",m.status==="active"?"bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20":"bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20")}>{m.status==="active"?<ShieldCheck className="w-3 h-3"/>:<ShieldOff className="w-3 h-3"/>}{m.status==="active"?"Active":"Killed"}</div>
          </div>))}</div>)}
    </div>
  );
}

// ═══════ ADD KEY MODAL ═══════
function AddKeyModal({ onClose, onAdd }: { onClose: ()=>void; onAdd: (p:string,k:string,l:string)=>void }) {
  const [provider, setProvider] = useState(""); const [apiKey, setApiKey] = useState(""); const [label, setLabel] = useState(""); const [sub, setSub] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if(!provider||!apiKey||!label){toast.error("Fill all fields");return;} setSub(true); await onAdd(provider,apiKey,label); setSub(false); };
  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{scale:0.95}} animate={{scale:1}} exit={{scale:0.95}} onClick={e=>e.stopPropagation()} className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200"><div className="text-sm font-bold text-slate-800">Add API Key</div><button onClick={onClose}><X className="w-5 h-5 text-slate-400"/></button></div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Provider Name</label><input value={provider} onChange={e=>setProvider(e.target.value)} placeholder="e.g. OpenAI, Anthropic, Mistral..." className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"/></div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Label</label><input value={label} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Production GPT-4o" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"/></div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">API Key</label><input type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="sk-..." className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300 font-mono"/><p className="text-[10px] text-slate-300 mt-1">Masked after save. Cannot be retrieved.</p></div>
          <div className="flex gap-3 pt-2"><button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:border-slate-300">Cancel</button><button type="submit" disabled={sub} className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-500 disabled:opacity-50">{sub?"Saving...":"Register Key"}</button></div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ═══════ ADD MODEL MODAL ═══════
function AddModelModal({ onClose, onAdd }: { onClose: ()=>void; onAdd: (d: { name: string; provider: string; type: "cloud" | "local"; endpoint?: string; costPer1k?: number; color?: string })=>void }) {
  const [name, setName] = useState(""); const [provider, setProvider] = useState(""); const [type, setType] = useState<"cloud"|"local">("cloud"); const [endpoint, setEndpoint] = useState(""); const [cost, setCost] = useState("0"); const [color, setColor] = useState("#10b981"); const [sub, setSub] = useState(false);
  const COLORS = ["#10b981","#d97706","#3b82f6","#e879f9","#ef4444","#14b8a6","#f59e0b","#8b5cf6","#ec4899","#06b6d4"];
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if(!name||!provider){toast.error("Fill name & provider");return;} setSub(true); await onAdd({name,provider,type,endpoint,costPer1k:parseFloat(cost),color}); setSub(false); };
  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{scale:0.95}} animate={{scale:1}} exit={{scale:0.95}} onClick={e=>e.stopPropagation()} className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200"><div className="text-sm font-bold text-slate-800">Add Model to Gateway</div><button onClick={onClose}><X className="w-5 h-5 text-slate-400"/></button></div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Model Name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. GPT-4o" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"/></div>
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Provider</label><input value={provider} onChange={e=>setProvider(e.target.value)} placeholder="e.g. OpenAI" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300"/></div>
          </div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Type</label><div className="flex gap-2">{(["cloud","local"] as const).map(t=><button key={t} type="button" onClick={()=>setType(t)} className={cn("flex-1 px-3 py-2 rounded-lg text-[11px] font-bold border",type===t?"bg-slate-100 border-slate-300 text-slate-800":"border-slate-200 text-slate-400")}>{t==="cloud"?"☁️ Cloud":"🖥️ Local"}</button>)}</div></div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">API Endpoint (optional)</label><input value={endpoint} onChange={e=>setEndpoint(e.target.value)} placeholder="https://api.openai.com/v1" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300 font-mono"/></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Cost/1K tokens</label><input type="number" step="0.0001" value={cost} onChange={e=>setCost(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums"/></div>
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Color</label><div className="flex gap-1.5 flex-wrap">{COLORS.map(c=><button key={c} type="button" onClick={()=>setColor(c)} className={cn("w-6 h-6 rounded-full border-2 transition-all",color===c?"border-white scale-110":"border-transparent")} style={{backgroundColor:c}}/>)}</div></div>
          </div>
          <div className="flex gap-3 pt-2"><button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:border-slate-300">Cancel</button><button type="submit" disabled={sub} className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-500 disabled:opacity-50">{sub?"Adding...":"Add Model"}</button></div>
        </form>
      </motion.div>
    </motion.div>
  );
}
