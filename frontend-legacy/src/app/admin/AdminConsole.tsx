"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shield,
  BarChart3,
  AlertTriangle,
  ScrollText,
  Users,
  Monitor,
  FileBarChart,
  Settings as SettingsIcon,
  LogOut,
  Lock,
} from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import type { ViewName } from "@/lib/types";
import OverviewView from "./views/OverviewView";
import IncidentsView from "./views/IncidentsView";
import PoliciesView from "./views/PoliciesView";
import UsersView from "./views/UsersView";
import EndpointsView from "./views/EndpointsView";
import ReportsView from "./views/ReportsView";
import SettingsView from "./views/SettingsView";

const NAV: { view: ViewName; icon: React.ReactNode; label: string }[] = [
  { view: "overview", icon: <BarChart3 className="w-4 h-4" />, label: "Overview" },
  { view: "incidents", icon: <AlertTriangle className="w-4 h-4" />, label: "Incidents" },
  { view: "policies", icon: <ScrollText className="w-4 h-4" />, label: "Policies" },
  { view: "users", icon: <Users className="w-4 h-4" />, label: "Users" },
  { view: "endpoints", icon: <Monitor className="w-4 h-4" />, label: "Endpoints" },
  { view: "reports", icon: <FileBarChart className="w-4 h-4" />, label: "Reports" },
  { view: "settings", icon: <SettingsIcon className="w-4 h-4" />, label: "Settings" },
];

const TITLES: Record<ViewName, string> = {
  overview: "Security Overview",
  incidents: "Incidents",
  policies: "Policies",
  users: "Users",
  endpoints: "Endpoints",
  reports: "Reports",
  settings: "Settings",
};

export default function AdminConsole() {
  const router = useRouter();
  const { session, loading, logout } = useAuth();
  const [activeView, setActiveView] = useState<ViewName>("overview");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
  }, [loading, session, router]);

  if (loading || !session) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Shield className="w-8 h-8 text-slate-300 animate-pulse" />
      </div>
    );
  }

  const initials = (session.email[0] ?? "?").toUpperCase();
  const userLabel = session.username || session.email.split("@")[0];

  return (
    <div className="flex h-screen w-full overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Shield className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">Sentinel</div>
            <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
              {session.orgName}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV.map(({ view, icon, label }) => {
            const isActive = activeView === view;
            return (
              <button
                key={view}
                onClick={() => setActiveView(view)}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors text-left",
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <span className={cn(isActive ? "text-white" : "text-slate-400")}>{icon}</span>
                <span className="flex-1">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{userLabel}</div>
              <div className="text-[10px] text-slate-500 truncate capitalize">{session.role}</div>
            </div>
            <button
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              title="Sign out"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between px-6 flex-shrink-0 z-10">
          <div className="flex items-center gap-4">
            <h1 className="text-sm font-bold tracking-tight text-slate-800">{TITLES[activeView]}</h1>
            <div className="h-4 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 pulse-dot" />
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                Operational
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider shadow-sm">
            <Lock className="w-3 h-3" />
            TLS 1.3
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            {activeView === "overview" && <OverviewView key="o" />}
            {activeView === "incidents" && <IncidentsView key="i" />}
            {activeView === "policies" && <PoliciesView key="p" />}
            {activeView === "users" && <UsersView key="u" />}
            {activeView === "endpoints" && <EndpointsView key="e" />}
            {activeView === "reports" && <ReportsView key="r" />}
            {activeView === "settings" && <SettingsView key="s" />}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
