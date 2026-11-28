"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard, KeyRound, Activity, Database, Brain, Users, BarChart3,
  ShieldCheck, AlertTriangle, Server, FileLock2, Search, FileText, Globe, LogOut, Shield,
  ShieldOff, Plug, Settings, BookOpen, LifeBuoy, Bot, ExternalLink, MessageSquare
} from "lucide-react";
import React, { Suspense } from "react";
import { useAuth } from "@/lib/AuthContext";

interface NavItem {
  view: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}

interface RouteItem {
  href: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}

const MAIN_NAV: NavItem[] = [
  { view: "overview", label: "Overview", Icon: LayoutDashboard },
  { view: "api-vault", label: "API Key Vault", Icon: KeyRound },
  { view: "security-feed", label: "Security Feed", Icon: Activity },
  { view: "models", label: "Model Registry", Icon: Database },
  { view: "private-llms", label: "Private LLMs", Icon: Brain },
  { view: "users", label: "User Management", Icon: Users },
  { view: "cost", label: "Cost Analytics", Icon: BarChart3 },
  { view: "roi", label: "Compliance & ROI", Icon: ShieldCheck },
];

const SENTINEL_NAV: NavItem[] = [
  { view: "incidents", label: "Endpoint Incidents", Icon: AlertTriangle },
  { view: "devices", label: "Agents (UEM)", Icon: Server },
  { view: "policies", label: "Detection Policies", Icon: FileLock2 },
  { view: "shadow-ai", label: "Shadow AI Blocker", Icon: ShieldOff },
  { view: "forensics", label: "Forensics", Icon: Search },
  { view: "reports", label: "Reports", Icon: FileText },
  { view: "threat-intel", label: "Threat Intelligence", Icon: Globe },
];

const PLATFORM_NAV: RouteItem[] = [
  { href: "/console/integrations", label: "Integrations", Icon: Plug },
  { href: "/console/settings", label: "Settings", Icon: Settings },
  { href: "/console/docs", label: "Documentation", Icon: BookOpen },
  { href: "/console/support", label: "Support", Icon: LifeBuoy },
  { href: "/console/chat", label: "Analyst AI Chat", Icon: Bot },
];

const WORKSPACE_LINKS: RouteItem[] = [
  { href: "/admin", label: "Admin Overview", Icon: ExternalLink },
  { href: "/chat", label: "Employee AI Chat", Icon: MessageSquare },
];

function SidebarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { session, logout } = useAuth();
  const activeView = searchParams?.get("view") || "overview";
  const isConsoleHome = pathname === "/console";

  const handleLogout = () => {
    logout();
  };

  const renderLink = ({ view, label, Icon }: NavItem) => {
    const active = isConsoleHome && activeView === view;
    const href = view === "users" ? "/console/users" : `/console?view=${view}`;
    const isUsersRoute = view === "users" && pathname === "/console/users";
    const isActive = active || isUsersRoute;
    return (
      <Link
        key={view}
        href={href}
        className={`flex items-center px-4 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all duration-200 group relative ${
          isActive
            ? "bg-primary/10 text-primary border-l-2 border-primary dark:bg-primary/15 dark:text-primary dark:border-primary"
            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5"
        }`}
      >
        <Icon size={16} className={`mr-3 transition-colors ${isActive ? "text-primary dark:text-primary" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"}`} />
        <span className="truncate">{label}</span>
        {isActive && (
          <span className="absolute right-3 w-1.5 h-1.5 rounded-full bg-primary dark:bg-primary pulse-active-blue shrink-0" />
        )}
      </Link>
    );
  };

  const renderRouteLink = ({ href, label, Icon }: RouteItem) => {
    const isActive = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        className={`flex items-center px-4 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all duration-200 group relative ${
          isActive
            ? "bg-primary/10 text-primary border-l-2 border-primary dark:bg-primary/15 dark:text-primary dark:border-primary"
            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5"
        }`}
      >
        <Icon size={16} className={`mr-3 transition-colors ${isActive ? "text-primary dark:text-primary" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"}`} />
        <span className="truncate">{label}</span>
        {isActive && (
          <span className="absolute right-3 w-1.5 h-1.5 rounded-full bg-primary dark:bg-primary pulse-active-blue shrink-0" />
        )}
      </Link>
    );
  };

  return (
    <aside className="theme-transition bg-slate-50 dark:bg-[#0b0f19] border-r border-slate-200/70 dark:border-slate-800/40 flex flex-col h-screen w-64 py-6 shrink-0 relative">
      {/* Brand Header */}
      <div className="px-6 mb-6 flex items-center gap-3">
        <div className="h-9 w-9 bg-primary dark:bg-primary/10 border border-primary/20 dark:border-primary/30 rounded-xl flex items-center justify-center shrink-0 shadow-sm shadow-primary/20">
          <Shield size={18} className="text-white dark:text-primary" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-none tracking-tight font-heading flex items-center gap-1">
            SENITAL
          </h1>
          <p className="font-sans text-[9px] font-bold tracking-widest uppercase text-slate-500 dark:text-slate-500 mt-1">
            ENDPOINT &amp; AI-DLP
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 space-y-6 scrollbar-thin">
        {/* Main Section */}
        <div>
          <h3 className="px-4 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500 mb-2">
            Main Management
          </h3>
          <nav className="flex flex-col gap-0.5">
            {MAIN_NAV.map(renderLink)}
          </nav>
        </div>

        {/* Sentinel Section */}
        <div>
          <h3 className="px-4 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500 mb-2">
            Sentinel (Endpoint DLP)
          </h3>
          <nav className="flex flex-col gap-0.5">
            {SENTINEL_NAV.map(renderLink)}
          </nav>
        </div>

        {/* Platform Section */}
        <div>
          <h3 className="px-4 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500 mb-2">
            Platform
          </h3>
          <nav className="flex flex-col gap-0.5">
            {PLATFORM_NAV.map(renderRouteLink)}
            <div className="my-1.5 border-t border-slate-200/70 dark:border-slate-800/60 mx-3" />
            {WORKSPACE_LINKS.map(renderRouteLink)}
          </nav>
        </div>
      </div>

      {/* User Profile Badge Bottom */}
      <div className="mt-auto px-4 pt-4 border-t border-slate-200/70 dark:border-slate-800/40 bg-slate-100/50 dark:bg-black/10">
        <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#10131a]/60 border border-slate-200/60 dark:border-slate-800/30 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8.5 w-8.5 rounded-lg bg-primary/10 dark:bg-primary/10 flex items-center justify-center text-xs font-bold text-primary dark:text-primary shrink-0">
              {(session?.email?.[0] ?? "A").toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate leading-tight">
                {session?.role?.replace("_", " ") ?? "Admin"}
              </p>
              <p className="text-[9px] text-slate-500 dark:text-slate-500 truncate mt-0.5">
                {session?.email ?? "admin@senital.ai"}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export function Sidebar() {
  return (
    <Suspense fallback={
      <aside className="bg-slate-50 dark:bg-[#0b0f19] border-r border-slate-200/50 dark:border-slate-800/40 w-64 h-screen py-6 flex flex-col shrink-0">
        <div className="px-6 mb-8 flex items-center gap-3">
          <div className="h-8 w-8 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        </div>
      </aside>
    }>
      <SidebarInner />
    </Suspense>
  );
}
