"use client";

import React, { useEffect, useState } from "react";
import {
  Shield, Plus, MessageSquare, Terminal,
  Settings, ShieldAlert, BadgeCheck,
  Command, Layers, Database, Lock, Trash2
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChatContext } from "@/lib/ChatContext";

const SAVED_PROMPTS = [
  { id: "p1", title: "Data Exfiltration Check", text: "Review this code and identify any potential data exfiltration vulnerabilities:" },
  { id: "p2", title: "PII Sanitization Rule", text: "Identify and explain how to sanitize all PII in the following text:" },
  { id: "p3", title: "API Key Audit", text: "Scan the following configuration for exposed API keys or secrets:" },
];

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

interface UserInfo { email: string; role: string; }

export function SecureSidebar() {
  const pathname = usePathname();
  const { sessions, activeSessionId, newSession, selectSession, deleteSession } = useChatContext();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/verify", { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        if (d.role) setUser({ email: d.email || "", role: d.role });
      })
      .catch(() => {});
  }, []);

  const roleLabel: Record<string, string> = {
    org_owner: "Admin · Lvl 4",
    manager: "Manager · Lvl 3",
    employee: "Employee · Lvl 2",
  };

  const handleTemplateClick = (text: string) => {
    // Dispatch a custom event the ChatInterface listens to
    window.dispatchEvent(new CustomEvent("shield:template", { detail: { text } }));
  };

  return (
    <aside className="w-64 h-screen bg-zinc-950 border-r border-zinc-800 flex flex-col shrink-0">
      {/* Brand */}
      <div className="h-14 flex items-center gap-3 px-6 border-b border-zinc-800/50">
        <div className="w-6 h-6 rounded bg-zinc-100 flex items-center justify-center">
          <Shield className="w-3.5 h-3.5 text-zinc-950" />
        </div>
        <span className="text-xs font-bold uppercase tracking-widest text-zinc-100">Shield.ai</span>
      </div>

      {/* New Session */}
      <div className="p-4">
        <button
          onClick={() => newSession()}
          className="w-full h-10 flex items-center justify-between px-4 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-950 text-xs font-bold transition-all group"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-3.5 h-3.5" />
            New Session
          </div>
          <div className="flex items-center gap-0.5 opacity-40 group-hover:opacity-60 transition-opacity">
            <Command className="w-2.5 h-2.5" />
            <span className="text-[10px]">K</span>
          </div>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 space-y-8 scrollbar-hide py-2">

        {/* Recent Sessions */}
        <section>
          <div className="flex items-center gap-2 text-[10px] font-black text-zinc-600 uppercase tracking-widest mb-4">
            <MessageSquare className="w-3 h-3" />
            Recent Sessions
          </div>
          <div className="space-y-1">
            {sessions.length === 0 && (
              <p className="text-[10px] text-zinc-700 px-2">No sessions yet.</p>
            )}
            {sessions.map(session => (
              <div
                key={session.id}
                className="relative group"
                onMouseEnter={() => setHoveredId(session.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <button
                  onClick={() => selectSession(session.id)}
                  className={cn(
                    "w-full flex flex-col p-2.5 rounded-md border transition-all text-left pr-8",
                    session.id === activeSessionId
                      ? "bg-zinc-900 border-zinc-700 text-zinc-100"
                      : "border-transparent hover:bg-zinc-900 hover:border-zinc-800 text-zinc-400"
                  )}
                >
                  <div className="text-[11px] font-bold truncate mb-1 group-hover:text-zinc-100 transition-colors">
                    {session.title}
                  </div>
                  <div className="text-[9px] font-bold text-zinc-600 uppercase tracking-tight">
                    {timeAgo(session.updatedAt)} · {session.messages.length} msg{session.messages.length !== 1 ? "s" : ""}
                  </div>
                </button>
                {hoveredId === session.id && (
                  <button
                    onClick={e => { e.stopPropagation(); deleteSession(session.id); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-zinc-600 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Security Templates */}
        <section>
          <div className="flex items-center gap-2 text-[10px] font-black text-zinc-600 uppercase tracking-widest mb-4">
            <Database className="w-3 h-3" />
            Security Templates
          </div>
          <div className="space-y-1">
            {SAVED_PROMPTS.map(prompt => (
              <button
                key={prompt.id}
                onClick={() => handleTemplateClick(prompt.text)}
                className="w-full h-9 flex items-center gap-3 px-3 rounded-md hover:bg-zinc-900 text-[11px] font-bold text-zinc-500 hover:text-zinc-100 transition-all group"
              >
                <Terminal className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100" />
                {prompt.title}
              </button>
            ))}
          </div>
        </section>

        {/* Infrastructure */}
        <section>
          <div className="flex items-center gap-2 text-[10px] font-black text-zinc-600 uppercase tracking-widest mb-4">
            <Layers className="w-3 h-3" />
            Infrastructure
          </div>
          <nav className="space-y-1">
            {user?.role !== "employee" && (
              <Link href="/admin" className={cn(
                "h-9 flex items-center justify-between px-3 rounded-md transition-all text-[11px] font-bold",
                pathname === "/admin" ? "bg-zinc-900 text-zinc-100 border border-zinc-800 shadow-xl" : "text-zinc-500 hover:bg-zinc-900"
              )}>
                <div className="flex items-center gap-3">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Security Hub
                </div>
                {pathname === "/admin" && <div className="w-1 h-1 bg-zinc-100 rounded-full" />}
              </Link>
            )}
          </nav>
        </section>
      </div>

      {/* User Footer */}
      <div className="p-4 bg-zinc-950 border-t border-zinc-800">
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-lg p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">Quantum-Safe</span>
            </div>
            <Lock className="w-3 h-3 text-zinc-600" />
          </div>

          <div className="h-px w-full bg-zinc-800" />

          <div className="flex items-center gap-3 group">
            <div className="w-8 h-8 rounded bg-zinc-100 flex items-center justify-center shrink-0">
              <span className="text-[10px] font-black text-zinc-950">
                {user?.email?.[0]?.toUpperCase() ?? "?"}
              </span>
            </div>
            <div className="flex-1 text-left min-w-0">
              <div className="text-[11px] font-extrabold text-zinc-100 truncate uppercase tracking-tight italic">
                {user?.email?.split("@")[0] ?? "…"}
              </div>
              <div className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-1">
                {roleLabel[user?.role ?? ""] ?? user?.role ?? ""}
                <BadgeCheck className="w-2.5 h-2.5 text-blue-500" />
              </div>
            </div>
            <Settings className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          </div>
        </div>
      </div>
    </aside>
  );
}
