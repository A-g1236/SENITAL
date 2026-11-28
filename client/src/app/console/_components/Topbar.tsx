"use client";

import React, { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Cpu } from "lucide-react";

const VIEW_TITLES: Record<string, string> = {
  overview: "Overview",
  devices: "Sentinel · Agents",
  incidents: "Sentinel · Endpoint Incidents",
  policies: "Sentinel · Detection Policies",
  "shadow-ai": "Sentinel · Shadow AI Blocker",
  "api-vault": "API Key Vault",
  "security-feed": "Security Feed",
  models: "Model Registry",
  "private-llms": "Private LLMs",
  users: "User Management",
  cost: "Cost Analytics",
  roi: "Compliance & ROI",
  forensics: "Sentinel · Forensics",
  reports: "Sentinel · Reports",
  "threat-intel": "Sentinel · Threat Intelligence",
};

const ROUTE_TITLES: Record<string, string> = {
  "/console/integrations": "Platform · Integrations",
  "/console/settings": "Platform · Settings",
  "/console/docs": "Platform · Documentation",
  "/console/support": "Platform · Support",
  "/console/chat": "Platform · Analyst AI Chat",
  "/console/users": "User Management",
  "/console/reports": "Sentinel · Reports",
  "/console/devices": "Sentinel · Agents",
  "/console/incidents": "Sentinel · Endpoint Incidents",
  "/console/policies": "Sentinel · Detection Policies",
};

function TopbarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const view = searchParams?.get("view") || "overview";
  const title = (pathname && ROUTE_TITLES[pathname]) || VIEW_TITLES[view] || "Overview";

  return (
    <header className="theme-transition bg-white/80 dark:bg-[#030712]/75 backdrop-blur-md sticky top-0 z-40 flex h-16 w-full items-center justify-between px-6 border-b border-slate-200/70 dark:border-slate-800/40 shadow-sm">
      {/* Left side: View Title, Divider, Operational Indicator */}
      <div className="flex items-center gap-4 min-w-0">
        <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 font-heading truncate">
          {title}
        </h2>
        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
        <div className="flex items-center gap-2 shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Operational
          </span>
        </div>
      </div>

      {/* Right side: PQC-KEM, ThemeToggle, Profile Menu */}
      <div className="flex items-center gap-3 shrink-0">
        {/* PQC-KEM security status badge */}
        <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-primary/10 dark:bg-primary/20 border border-primary/20 px-3 py-1 text-[10px] font-bold text-primary uppercase tracking-widest shadow-[0_0_10px_rgba(59,130,246,0.1)]">
          <Cpu className="w-3.5 h-3.5 animate-pulse text-primary" />
          <span>PQC-KEM ACTIVE</span>
        </div>

        {/* Theme switcher */}
        <ThemeToggle className="hover:scale-105" />

        {/* Profile Avatar / Menu */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
          <div className="h-8 w-8 rounded-full bg-primary/10 dark:bg-primary/20 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary">
            AD
          </div>
          <div className="hidden md:block text-left">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Admin User</div>
            <div className="text-[9px] font-semibold text-slate-500 dark:text-slate-500 uppercase tracking-wider">SecOps</div>
          </div>
        </div>
      </div>
    </header>
  );
}

export function Topbar() {
  return (
    <Suspense fallback={
      <header className="theme-transition bg-white/70 dark:bg-[#030712]/70 h-16 w-full flex items-center justify-between px-6 border-b border-slate-200/50 dark:border-slate-800/50">
        <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-8 w-8 bg-slate-200 dark:bg-slate-800 rounded-full animate-pulse" />
      </header>
    }>
      <TopbarInner />
    </Suspense>
  );
}
