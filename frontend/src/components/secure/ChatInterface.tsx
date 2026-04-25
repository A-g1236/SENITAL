"use client";

import React, { useState, useRef, useEffect } from "react";
import { useModel } from "@/lib/ModelContext";
import { useChatContext } from "@/lib/ChatContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    ShieldCheck, Zap, Loader2, ArrowUp,
    Terminal, Lock, Activity, Bot, User,
    Fingerprint, Cpu, ShieldAlert
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import { secureFetch } from "@/lib/api";

const DEFAULT_MODELS = [
  { id: "gpt-4o", name: "GPT-4o", latency: "142ms" },
  { id: "claude-3-5-sonnet", name: "Claude 3.5 Sonnet", latency: "188ms" },
];

function simulateSecureFilter(text: string) {
    const piiRegex = /([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|sk-[a-zA-Z0-9]{32,}|Project [A-Z]+|(\d{1,3}\.){3}\d{1,3})/gi;
    const parts = text.split(piiRegex);
    const matches = text.match(piiRegex);
    if (!matches) return <span>{text}</span>;
    const result: React.ReactNode[] = [];
    parts.forEach((part, i) => {
        if (part && !matches.includes(part)) result.push(<span key={`text-${i}`}>{part}</span>);
        if (matches[i]) result.push(
            <span key={`pii-${i}`} className="bg-zinc-800 text-zinc-300 font-mono text-[10px] uppercase font-bold border border-zinc-700 px-1.5 py-0.5 rounded mx-1 select-none">
                [REDACTED::{matches[i].slice(0, 4)}...]
            </span>
        );
    });
    return result;
}

export function ChatInterface() {
  const { activeModel, setActiveModel } = useModel();
  const { activeSession, activeSessionId, addMessage } = useChatContext();
  const { session: authSession, isEmployee } = useAuth();
  const [inputText, setInputText] = useState("");
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [detectedCount, setDetectedCount] = useState(0);
  const [availableModels, setAvailableModels] = useState<any[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const messages = activeSession?.messages ?? [];

  // Fetch models
  useEffect(() => {
    const fetchModels = async () => {
      try {
        const data: any = await secureFetch('/api/v1/models');
        const models = data.models.map((m: any) => ({
          id: m.id,
          name: m.name,
          latency: `${m.latency}ms`
        }));
        setAvailableModels(models);
      } catch (error) {
        console.error('Failed to fetch models:', error);
      }
    };
    fetchModels();
  }, []);

  // Listen for template events from sidebar
  useEffect(() => {
    const handler = (e: Event) => {
      const text = (e as CustomEvent).detail?.text;
      if (text) {
        setInputText(text);
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("shield:template", handler);
    return () => window.removeEventListener("shield:template", handler);
  }, []);

  // Live PII detection
  useEffect(() => {
    const piiRegex = /([a-z0-9._%+-]+@|sk-|Project |(\d{1,3}\.){3}\d{1,3})/gi;
    setDetectedCount(inputText.match(piiRegex)?.length ?? 0);
  }, [inputText]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Scroll to bottom when switching sessions
  useEffect(() => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "auto" }), 50);
  }, [activeSessionId]);

  const handleSend = async () => {
    if (!inputText.trim() || isScrubbing) return;
    setIsScrubbing(true);

    const userMsg = { id: Date.now(), role: "user" as const, content: inputText };
    addMessage(userMsg);
    setInputText("");

    // Build history from current session + new message
    const history = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));

    try {
        const data: any = await secureFetch("/v1/chat/completions", {
            method: "POST",
            body: JSON.stringify({ model: activeModel, messages: history })
        });

        addMessage({
            id: Date.now() + 1,
            role: "assistant",
            content: data.choices[0].message.content,
            redacted: data.redacted,
        });
    } catch {
        addMessage({
            id: Date.now() + 1,
            role: "assistant",
            content: "ERR_CONNECTION_REFUSED :: Gateway process interrupted. Sanitized log entry created.",
        });
    } finally {
        setIsScrubbing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#050505] overflow-hidden relative">
      {/* Background grid */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-[0.03]">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(16,185,129,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.1)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <motion.div
            animate={{ opacity: [0.3, 0.6, 0.3] }}
            transition={{ duration: 4, repeat: Infinity }}
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,#10b98120,transparent_70%)]"
        />
      </div>

      {/* Header */}
      <header className="h-14 border-b border-zinc-800 bg-zinc-950/50 backdrop-blur-md flex items-center justify-between px-6 z-40">
        <div className="flex items-center gap-6">
            <div className="flex items-center gap-3 bg-emerald-500/5 px-3 py-1 rounded-full border border-emerald-500/10">
                <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_10px_#10b981] animate-pulse" />
                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-400">Shield_Security_Active</div>
            </div>
            <div className="h-4 w-px bg-zinc-800" />
            <div className="flex items-center gap-4 text-zinc-500">
                <div className="flex items-center gap-2">
                    <Activity className="w-3 h-3" />
                    <span className="text-[10px] font-bold uppercase tracking-widest leading-none">
                        Latency: {availableModels.find(m => m.id === activeModel)?.latency ?? "—"}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <Lock className="w-3 h-3" />
                    <span className="text-[10px] font-bold uppercase tracking-widest leading-none">Status: Encrypted</span>
                </div>
            </div>
        </div>

        <Select value={activeModel} onValueChange={(val) => setActiveModel(val as any)}>
          <SelectTrigger className="w-48 h-9 bg-zinc-900/50 backdrop-blur-xl border-zinc-800 text-[10px] font-black uppercase tracking-widest text-zinc-100 rounded-lg shadow-2xl focus:ring-emerald-500/20 transition-all">
            <SelectValue placeholder="Intelligence Selector" />
          </SelectTrigger>
          <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-100 min-w-48 rounded-lg shadow-2xl p-1">
            {availableModels.map(m => (
              <SelectItem key={m.id} value={m.id}
                className="hover:bg-zinc-800 cursor-pointer py-2 px-3 rounded font-black text-[10px] uppercase tracking-widest my-0.5 focus:bg-zinc-100 focus:text-zinc-950">
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-12 scrollbar-hide flex flex-col items-center">
        {messages.length === 0 && (
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mt-32 max-w-sm"
            >
                <div className="w-16 h-16 bg-zinc-100/5 rounded-2xl flex items-center justify-center mx-auto mb-8 border border-zinc-100/10 shadow-2xl">
                    <Fingerprint className="w-8 h-8 text-zinc-500" />
                </div>
                <h2 className="text-xl font-bold tracking-tight mb-2 text-zinc-100">Secure AI Gateway</h2>
                <div className="text-[10px] font-black text-zinc-600 uppercase tracking-widest flex items-center justify-center gap-2 mb-6">
                    <Cpu className="w-3 h-3" /> Architecture: Level 4 Sanitization
                </div>
                <p className="text-zinc-500 text-xs font-bold leading-relaxed uppercase tracking-tight italic">
                    Type a prompt. All secrets, PII, and project identifiers are scrubbed before provider transmission.
                </p>
            </motion.div>
        )}

        <div className="w-full max-w-3xl space-y-12 pb-48">
            <AnimatePresence mode="popLayout">
                {messages.map(m => (
                    <motion.div
                        layout
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        key={m.id}
                        className="flex items-start gap-5 group"
                    >
                        <div className={cn(
                            "w-8 h-8 rounded shrink-0 flex items-center justify-center border transition-all",
                            m.role === "user" ? "bg-zinc-900 border-zinc-800 text-zinc-500 shadow-xl" : "bg-zinc-100 border-zinc-100 text-zinc-950 shadow-[0_0_15px_rgba(255,255,255,0.1)]"
                        )}>
                            {m.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 min-w-0 space-y-3">
                            <div className="flex items-center gap-3">
                                <span className="text-[10px] font-black uppercase text-zinc-100 tracking-widest">
                                    {m.role === "user" ? "Terminal :: user_root" : `Shield :: ${availableModels.find(mod => mod.id === activeModel)?.name ?? "System"}`}
                                </span>
                                <div className="h-px flex-1 bg-zinc-900" />
                                <span className="text-[9px] text-zinc-700 font-bold uppercase">LOG_IDENT: {Math.floor(m.id / 1000000)}</span>
                            </div>
                            <div className={cn(
                                "text-sm leading-relaxed text-zinc-400 font-medium font-sans selection:bg-zinc-800 selection:text-zinc-100",
                                m.role === "assistant" && "bg-zinc-900/40 p-4 rounded-lg border border-zinc-800/50"
                            )}>
                                {simulateSecureFilter(m.content)}
                            </div>
                        </div>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <footer className="absolute bottom-0 left-0 w-full p-8 flex flex-col items-center bg-gradient-to-t from-[#09090b] via-[#09090b]/80 to-transparent">
        <div className="w-full max-w-3xl relative">
            <AnimatePresence>
                {(isScrubbing || detectedCount > 0) && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="absolute -top-10 left-0 right-0 flex items-center justify-between px-2"
                    >
                        <div className="flex items-center gap-2 text-[10px] text-emerald-500 font-black uppercase tracking-[0.2em]">
                            {isScrubbing ? (
                                <><Loader2 className="w-3 h-3 animate-spin" /> Sanitizing Stream...</>
                            ) : (
                                <><ShieldCheck className="w-3 h-3" /> Scanner Prime</>
                            )}
                        </div>
                        {detectedCount > 0 && (
                            <div className="flex items-center gap-2 text-[10px] text-amber-500 font-black uppercase tracking-[0.2em] bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                <ShieldAlert className="w-3 h-3" /> {detectedCount} PII Detected
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="relative bg-zinc-900 border border-zinc-800 rounded shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] transition-all focus-within:border-zinc-700">
                <textarea
                    ref={textareaRef}
                    value={inputText}
                    onChange={e => setInputText(e.target.value)}
                    placeholder="ENTER SECURE PROMPT..."
                    rows={1}
                    autoFocus
                    className="w-full bg-transparent border-none outline-none resize-none text-xs font-bold font-mono tracking-wide p-5 pr-20 text-zinc-100 placeholder:text-zinc-700 min-h-[56px] leading-relaxed"
                    onKeyDown={e => {
                        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
                    }}
                />
                <div className="absolute right-3 top-3">
                    <button
                        onClick={handleSend}
                        disabled={!inputText.trim() || isScrubbing}
                        className="w-10 h-10 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-5 disabled:hover:bg-zinc-100 text-zinc-950 flex items-center justify-center rounded transition-all shadow-2xl active:scale-95"
                    >
                        <ArrowUp className="w-4 h-4 text-zinc-950" />
                    </button>
                </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-6">
                <div className="flex items-center gap-2 text-[9px] font-black text-zinc-600 uppercase tracking-widest">
                    <Terminal className="w-3 h-3" />
                    Bypass Logged
                </div>
                <div className="flex items-center gap-2 text-[9px] font-black text-zinc-600 uppercase tracking-widest">
                    <Fingerprint className="w-3 h-3" />
                    Auth: VALIDATED
                </div>
            </div>
        </div>
      </footer>
    </div>
  );
}
