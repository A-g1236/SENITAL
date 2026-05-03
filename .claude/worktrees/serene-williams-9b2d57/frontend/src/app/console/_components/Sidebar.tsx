"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Server, ShieldAlert, FileLock2, Users, Settings, FileText,
  Plug, MessageSquareText, LifeBuoy, BookOpen, ShieldCheck,
} from "lucide-react";

const NAV: Array<{ href: string; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { href: "/console", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/console/devices", label: "Devices", Icon: Server },
  { href: "/console/incidents", label: "Incidents", Icon: ShieldAlert },
  { href: "/console/policies", label: "Policies", Icon: FileLock2 },
  { href: "/console/users", label: "Users", Icon: Users },
  { href: "/console/integrations", label: "Integrations", Icon: Plug },
  { href: "/console/reports", label: "Reports", Icon: FileText },
  { href: "/console/chat", label: "AI Assistant", Icon: MessageSquareText },
  { href: "/console/settings", label: "Settings", Icon: Settings },
];

const FOOTER_NAV: Array<{ href: string; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { href: "/console/support", label: "Support", Icon: LifeBuoy },
  { href: "/console/docs", label: "Documentation", Icon: BookOpen },
];

export function Sidebar() {
  const pathname = usePathname() ?? "";
  const isActive = (href: string) => href === "/console" ? pathname === href : pathname.startsWith(href);

  return (
    <aside className="bg-slate-900 border-r border-white/10 flex flex-col h-screen w-64 py-6 shrink-0">
      <div className="px-6 mb-8 flex items-center gap-3">
        <div className="h-8 w-8 bg-[var(--tac-primary-action)] rounded flex items-center justify-center shrink-0">
          <ShieldCheck size={18} className="text-white" />
        </div>
        <div>
          <h1 className="text-xl font-black text-white leading-none tracking-tight">SENTINEL</h1>
          <p className="font-inter text-[11px] font-semibold tracking-widest uppercase text-blue-400 mt-1 opacity-80">
            Vigilance Engine
          </p>
        </div>
      </div>

      <nav className="flex-1 flex flex-col gap-1 px-2 text-[11px] font-semibold tracking-wider uppercase">
        {NAV.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              className={
                active
                  ? "bg-blue-500/10 text-blue-400 border-r-2 border-blue-500 flex items-center px-4 py-3 gap-3"
                  : "text-slate-400 flex items-center px-4 py-3 hover:bg-white/5 hover:text-white transition-all gap-3"
              }
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>

      <nav className="px-2 mt-auto flex flex-col gap-1 border-t border-white/5 pt-4 text-[11px] font-semibold tracking-wider uppercase">
        {FOOTER_NAV.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="text-slate-400 flex items-center px-4 py-3 hover:bg-white/5 hover:text-white transition-all gap-3"
          >
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
