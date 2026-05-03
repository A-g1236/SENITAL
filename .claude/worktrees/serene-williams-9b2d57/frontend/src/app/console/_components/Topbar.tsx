"use client";

import { Bell, MessageCircle, Moon, Search } from "lucide-react";

export function Topbar() {
  return (
    <header className="bg-slate-950 border-b border-white/10 shadow-sm flex justify-between items-center h-16 px-6 w-full shrink-0">
      <div className="flex items-center gap-4">
        <div className="text-lg font-black tracking-widest text-blue-500 uppercase">
          Sentinel Administrative Console
        </div>
      </div>

      <div className="flex-1 max-w-md ml-8 mr-auto relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Search devices, IPs, or incidents…"
          className="w-full bg-[var(--tac-surface-container)] border border-[var(--tac-outline-variant)] text-[var(--tac-on-surface)] rounded-full py-1.5 pl-10 pr-4 text-sm focus:ring-1 focus:ring-[var(--tac-primary)] focus:border-[var(--tac-primary)] placeholder:text-[var(--tac-outline)] outline-none transition-all"
        />
      </div>

      <div className="flex items-center gap-2">
        <button className="text-slate-400 hover:bg-white/5 transition-colors p-2 rounded-full" aria-label="Toggle theme">
          <Moon size={18} />
        </button>
        <button className="text-slate-400 hover:bg-white/5 transition-colors p-2 rounded-full relative" aria-label="Notifications">
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[var(--tac-error)] rounded-full border border-slate-950" />
          <Bell size={18} />
        </button>
        <button className="text-slate-400 hover:bg-white/5 transition-colors p-2 rounded-full mr-2" aria-label="Open chat">
          <MessageCircle size={18} />
        </button>
        <div className="h-8 w-8 rounded-full bg-[var(--tac-surface-container-high)] border border-[var(--tac-outline-variant)] flex items-center justify-center text-xs font-semibold text-[var(--tac-on-surface)]">
          AD
        </div>
      </div>
    </header>
  );
}
