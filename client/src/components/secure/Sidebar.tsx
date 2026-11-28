"use client";

import React, { useEffect, useState } from "react";
import { Plus, MessageSquare, Terminal, Shield, Trash2, Menu, X, ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChatContext } from "@/lib/ChatContext";
import { useAuth } from "@/lib/AuthContext";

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

export function SecureSidebar() {
  const { sessions, activeSessionId, newSession, selectSession, deleteSession } = useChatContext();
  const { session: user, logout } = useAuth();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleTemplateClick = (text: string) => {
    window.dispatchEvent(new CustomEvent("shield:template", { detail: { text } }));
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile toggle button */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-background border border-border text-foreground"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-background/60 backdrop-blur-sm z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-50 h-screen bg-sidebar border-r border-sidebar-border flex flex-col shrink-0 transition-all duration-300",
          collapsed ? "w-16" : "w-64",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand & Toggle */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-sidebar-border shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-primary-foreground" />
            </div>
            {!collapsed && (
              <span className="text-sm font-semibold text-foreground truncate">SENITAL</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex p-1.5 rounded-lg hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-sidebar-accent text-muted-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* New Chat Button */}
        <div className="p-3 shrink-0">
          <button
            onClick={() => {
              newSession();
              setMobileOpen(false);
            }}
            className={cn(
              "w-full h-10 flex items-center gap-2.5 px-4 rounded-xl",
              "bg-foreground/5 hover:bg-foreground/8 border border-border",
              "text-foreground text-sm font-medium transition-all",
              "backdrop-blur-lg"
            )}
          >
            <Plus className="w-4 h-4" />
            {!collapsed && <span>New Chat</span>}
          </button>
        </div>

        {/* Session History */}
        <div className={cn("flex-1 overflow-y-auto px-3 py-2 scrollbar-hide", collapsed && "px-2")}>
          <div className={cn("mb-3", collapsed && "hidden")}>
            <h3 className="text-xs font-medium text-muted-foreground px-2 mb-2">Recent Sessions</h3>
            <div className="space-y-1">
              {sessions.length === 0 ? (
                <p className="text-xs text-muted-foreground/60 px-2">No sessions yet</p>
              ) : (
                sessions.map(session => (
                  <div
                    key={session.id}
                    className="relative group"
                    onMouseEnter={() => setHoveredId(session.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <button
                      onClick={() => {
                        selectSession(session.id);
                        setMobileOpen(false);
                      }}
                      className={cn(
                        "w-full flex flex-col p-2 rounded-lg text-left transition-colors",
                        session.id === activeSessionId
                          ? "bg-sidebar-accent text-foreground"
                          : "hover:bg-sidebar-accent/50 text-muted-foreground"
                      )}
                    >
                      {!collapsed && (
                        <>
                          <div className="text-sm font-medium truncate">{session.title}</div>
                          <div className="text-[11px] text-muted-foreground/70 mt-0.5">
                            {timeAgo(session.updatedAt)} · {session.messages.length} messages
                          </div>
                        </>
                      )}
                      {collapsed && session.title.charAt(0).toUpperCase()}
                    </button>
                    {hoveredId === session.id && !collapsed && (
                      <button
                        onClick={e => { e.stopPropagation(); deleteSession(session.id); }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Security Templates */}
          {!collapsed && (
            <div className="mb-3">
              <h3 className="text-xs font-medium text-muted-foreground px-2 mb-2">Security Templates</h3>
              <div className="space-y-1">
                {SAVED_PROMPTS.map(prompt => (
                  <button
                    key={prompt.id}
                    onClick={() => handleTemplateClick(prompt.text)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-sidebar-accent/50 text-muted-foreground hover:text-foreground transition-colors text-sm"
                  >
                    <Terminal className="w-4 h-4 opacity-60" />
                    <span className="truncate">{prompt.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-sidebar-border bg-sidebar/50 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <span className="text-xs font-semibold text-primary-foreground">
                {user?.email?.[0]?.toUpperCase() ?? "?"}
              </span>
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">
                    {user?.email?.split("@")[0] ?? "User"}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate capitalize">
                    {user?.role?.replace("_", " ") ?? "Standard"}
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="p-1.5 rounded-lg hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
            {collapsed && (
              <button
                onClick={logout}
                className="p-1.5 rounded-lg hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
