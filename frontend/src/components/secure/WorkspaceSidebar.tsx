"use client";

import React from "react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter } from "@/components/ui/sidebar";
import { MessageSquare, ShieldCheck, Settings, UserCircle, Plus, Clock } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

const CHAT_HISTORY = [
  { id: 1, title: "Q3 Project Phoenix Specs", date: "Today" },
  { id: 2, title: "Reviewing vendor API keys", date: "Today" },
  { id: 3, title: "Compliance report draft", date: "Yesterday" },
];

export function WorkspaceSidebar() {
  return (
    <Sidebar className="w-[260px] border-r border-white/5 bg-slate-950 text-slate-300">
      <SidebarContent>
        {/* New Chat Action */}
        <div className="p-4">
            <Button className="w-full justify-start gap-2 bg-indigo-600 hover:bg-indigo-500 text-white border-none shadow-lg shadow-indigo-600/20 py-6 text-sm font-bold uppercase tracking-tight">
                <Plus className="w-4 h-4" />
                New Chat
            </Button>
        </div>

        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] text-slate-600 font-bold uppercase tracking-widest px-6 py-2 flex items-center gap-2">
            <Clock className="w-3 h-3" /> Today
          </SidebarGroupLabel>
          <SidebarGroupContent className="px-2">
            <SidebarMenu>
              {CHAT_HISTORY.filter(c => c.date === "Today").map((chat) => (
                <SidebarMenuItem key={chat.id}>
                  <SidebarMenuButton className="flex flex-col items-start gap-0.5 h-auto py-3 px-4 hover:bg-slate-900 rounded-xl transition-all border border-transparent hover:border-white/5">
                    <span className="text-sm font-semibold truncate w-full text-slate-300">{chat.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] text-slate-600 font-bold uppercase tracking-widest px-6 py-2 flex items-center gap-2 mt-4">
            <Clock className="w-3 h-3" /> Yesterday
          </SidebarGroupLabel>
          <SidebarGroupContent className="px-2">
            <SidebarMenu>
              {CHAT_HISTORY.filter(c => c.date === "Yesterday").map((chat) => (
                <SidebarMenuItem key={chat.id}>
                  <SidebarMenuButton className="flex flex-col items-start gap-0.5 h-auto py-3 px-4 hover:bg-slate-900 rounded-xl transition-all border border-transparent hover:border-white/5">
                    <span className="text-sm font-semibold truncate w-full text-slate-400">{chat.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 mt-auto space-y-2 bg-slate-950">
        <Separator className="bg-white/5 mb-4" />
        <button className="flex items-center justify-between px-4 py-3 w-full text-[10px] font-bold uppercase tracking-widest text-slate-500 hover:bg-slate-900 rounded-xl transition-all group">
            <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>System Operational</span>
            </div>
        </button>
        <button className="flex items-center gap-3 px-4 py-2 w-full text-xs font-semibold hover:bg-slate-900 hover:text-white rounded-lg transition-all group">
            <UserCircle className="w-4 h-4 text-slate-600 group-hover:text-white" />
            <span>bill@shield.ai</span>
        </button>
      </SidebarFooter>
    </Sidebar>
  );
}
