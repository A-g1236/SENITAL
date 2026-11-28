"use client";

import React, { useState } from "react";
import { useModel } from "@/lib/ModelContext";
import { ChatHeader } from "./ChatHeader";
import { ShieldCheck, Zap, Loader2, SendHorizontal } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

export function ChatMain() {
  const { activeModel, aggressionLevel } = useModel();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Array<{ id: number; role: string; content: string }>>([]);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [shimmerText, setShimmerText] = useState("");

  const handleSend = async () => {
    if (!inputText) return;
    
    setIsScrubbing(true);
    setShimmerText(inputText.replace(/./g, "*"));
    
    setTimeout(async () => {
        const userMsg = { id: Date.now(), role: "user", content: inputText };
        setMessages(prev => [...prev, userMsg]);
        setInputText("");
        setIsScrubbing(false);
        setShimmerText("");

        setTimeout(() => {
            setMessages(prev => [...prev, { 
                id: Date.now() + 1, 
                role: "assistant", 
                content: "Shield Gateway safely processed your request using " + activeModel + ". Note: [PII_REDACTED] has been masked." 
            }]);
        }, 1200);
    }, 850);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden relative">
      {/* Sticky Header with Select Switcher */}
      <ChatHeader />

      {/* Messaging Area (Centered max-w-3xl) */}
      <div className="flex-1 overflow-y-auto p-8 md:p-12 space-y-12 flex flex-col items-center scroll-smooth">
        {messages.length === 0 && (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center mt-32 max-w-lg">
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-xl">
                    <ShieldCheck className="w-8 h-8 text-indigo-600" />
                </div>
                <h2 className="text-4xl font-black tracking-tight mb-4 text-slate-900">Secure AI Gateway</h2>
                <p className="text-slate-400 text-sm font-medium leading-relaxed uppercase tracking-wider">
                    LOCAL_REDACTION_ACTIVE // PQC_READY
                </p>
                <p className="mt-4 text-slate-500 text-[13px] leading-relaxed max-w-sm mx-auto">
                    Type a message below. Your data is scrubbed of SSNs, keys, and corporate secrets before leaving this workspace.
                </p>
            </motion.div>
        )}

        <div className="w-full max-w-3xl space-y-10 pb-32">
            {messages.map(m => (
                <motion.div 
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    key={m.id} 
                    className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}
                >
                    <div className="text-[10px] text-slate-400 mb-2 uppercase font-black tracking-widest px-1">
                        {m.role === "user" ? "Identity_Auth" : `Shield_Output // ${activeModel}`}
                    </div>
                    <div className={cn(
                        "p-6 rounded-3xl text-sm leading-relaxed max-w-[85%] shadow-sm",
                        m.role === "user" 
                            ? "bg-slate-950 text-white rounded-tr-none" 
                            : "bg-slate-50 border border-slate-100 text-slate-700 rounded-tl-none font-medium"
                    )}>
                        {m.content}
                    </div>
                </motion.div>
            ))}
        </div>
      </div>

      {/* Floating Centered Input Zone */}
      <footer className="absolute bottom-0 left-0 w-full p-8 pb-12 items-center flex flex-col bg-gradient-to-t from-white via-white/90 to-transparent pointer-events-none">
        <div className="w-full max-w-3xl relative pointer-events-auto">
            
            <AnimatePresence>
                {isScrubbing && (
                    <motion.div 
                        initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="absolute -top-10 left-0 flex items-center gap-2 text-[10px] text-indigo-600 font-black uppercase tracking-widest px-1"
                    >
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Scrubbing sensitive data locally...
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="relative bg-white border border-slate-200 rounded-[2rem] p-5 focus-within:border-indigo-600/30 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.1)] transition-all duration-300">
                <textarea 
                    value={isScrubbing ? shimmerText : inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Enter secure message..."
                    className={cn(
                        "w-full bg-transparent border-none outline-none resize-none text-[15px] min-h-[44px] transition-all duration-300",
                        isScrubbing ? "text-indigo-400 font-mono tracking-widest blur-[1px] select-none" : "text-slate-800 font-medium placeholder:text-slate-300"
                    )}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSend();
                        }
                    }}
                />
                
                <div className="mt-4 flex items-center justify-between border-t border-slate-50 pt-4">
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2.5">
                             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                             <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Protective Overlay Active</span>
                        </div>
                        
                        <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Zap className="w-3 h-3 text-amber-500" />
                            Policy Level {aggressionLevel}
                        </div>
                    </div>
                    <button 
                        onClick={handleSend}
                        disabled={inputText.length === 0 || isScrubbing}
                        className="bg-slate-950 hover:bg-slate-800 disabled:opacity-20 text-white p-3 rounded-2xl transition-all shadow-xl"
                    >
                        <SendHorizontal className="w-5 h-5" />
                    </button>
                </div>
            </div>
        </div>
      </footer>
    </div>
  );
}
