"use client";

import React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Zap, Lock, Activity, Bot } from "lucide-react";
import { useModel } from "@/lib/ModelContext";
import { cn } from "@/lib/utils";

const MODELS = [
  { id: "gpt-4o", name: "GPT-4o (Standard)", provider: "OpenAI" },
  { id: "claude-3-5", name: "Claude 3.5 Sonnet", provider: "Anthropic" },
  { id: "gemini-1.5", name: "Gemini 1.5 Pro", provider: "Google" },
  { id: "deepseek-v3", name: "DeepSeek v3 (Coding)", provider: "DeepSeek" },
];

export function ChatHeader() {
  const { activeModel, setActiveModel } = useModel();

  return (
    <header className="sticky top-0 z-40 w-full h-16 border-b border-black/5 bg-white/70 backdrop-blur-xl flex items-center justify-between px-8 shadow-sm">
      {/* Left HUD: System Status */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            <Activity className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
            <span className="text-slate-900 font-extrabold">HUB_SYNC_ACTIVE</span>
        </div>
      </div>

      {/* Center HUD: Model Selector */}
      <div className="flex items-center gap-3">
        <Bot className="w-4 h-4 text-indigo-600" />
        <Select 
            value={activeModel} 
            onValueChange={(val) => setActiveModel(val as Parameters<typeof setActiveModel>[0])}
        >
          <SelectTrigger className="w-[200px] bg-slate-50 border-white/5 text-xs font-bold uppercase tracking-tight text-slate-800 focus:ring-1 focus:ring-indigo-600/20 rounded-xl py-5 shadow-sm">
            <SelectValue placeholder="Select Intelligence" />
          </SelectTrigger>
          <SelectContent className="bg-white border-slate-200 text-slate-800 min-w-[200px] rounded-xl shadow-2xl p-2">
            {MODELS.map(m => (
              <SelectItem 
                key={m.id} 
                value={m.id}
                className="hover:bg-indigo-600 hover:text-white cursor-pointer py-2.5 px-4 rounded-lg font-bold text-[10px] uppercase tracking-widest my-1 focus:bg-indigo-600 focus:text-white"
              >
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Right HUD: Privacy Shield */}
      <div className="flex items-center gap-4">
        <div className="h-4 w-[1px] bg-slate-200" />
        <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center">
                <div className="absolute w-6 h-6 bg-emerald-500/20 rounded-full blur-[8px] animate-pulse" />
                <ShieldCheck className="w-5 h-5 text-emerald-500 drop-shadow-[0_0_5px_rgba(16,185,129,0.8)]" />
            </div>
            <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Privacy Shield Active</div>
        </div>
      </div>
    </header>
  );
}
