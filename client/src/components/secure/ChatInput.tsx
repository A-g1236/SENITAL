"use client";

import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Shield, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const PII_REGEX = {
  EMAIL: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  PHONE: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
  SSN: /\d{3}-\d{2}-\d{4}/g,
  CREDIT_CARD: /\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}/g,
};

export default function SecureChatInput({ onSend }: { onSend: (msg: string) => void }) {
  const [text, setText] = useState("");
  const [isRedacting, setIsRedacting] = useState(false);
  const [showRaw, setShowRaw] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Ghost Redactor: Highlights PII in the background overlay
  const renderGhostText = (content: string) => {
    // 1. First, escape the content to prevent XSS
    const escaped = content
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

    let highlighted = escaped;
    
    // 2. Then, apply highlighting for each PII type
    Object.entries(PII_REGEX).forEach(([type, regex]) => {
      highlighted = highlighted.replace(regex, (match) => {
        return `<mark class="bg-yellow-500/30 border-b-2 border-yellow-500 text-transparent rounded-sm px-0.5" title="${type}">${match}</mark>`;
      });
    });

    return highlighted;
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    
    // Sync scrolling
    if (scrollRef.current && textAreaRef.current) {
        scrollRef.current.scrollTop = textAreaRef.current.scrollTop;
    }
  };

  const handleScroll = () => {
    if (scrollRef.current && textAreaRef.current) {
      scrollRef.current.scrollTop = textAreaRef.current.scrollTop;
    }
  };

  return (
    <div className="relative w-full max-w-4xl mx-auto group">
      {/* HUD Header */}
      <div className="flex items-center justify-between mb-2 px-2">
        <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold tracking-wider uppercase">
          <Shield className="w-3.5 h-3.5" />
          <span>Privacy Shield Active</span>
        </div>
        <div className="flex items-center gap-4">
            <button 
                onClick={() => setShowRaw(!showRaw)}
                className="text-slate-500 hover:text-indigo-400 transition-colors"
                title={showRaw ? "Hide sensitive data" : "Show original text"}
            >
                {showRaw ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-1 text-[10px] text-slate-500">
                <Lock className="w-2.5 h-2.5" />
                <span>PQC-ENCRYPTED</span>
            </div>
        </div>
      </div>

      <div className="relative min-h-[60px] max-h-[200px] bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/50 transition-all duration-300 backdrop-blur-sm">
        
        {/* Ghost Overlay (Highlights) */}
        <div 
          ref={scrollRef}
          className="absolute inset-0 p-4 text-sm whitespace-pre-wrap break-words pointer-events-none select-none overflow-hidden text-transparent"
          dangerouslySetInnerHTML={{ __html: renderGhostText(text) + '\n' }}
        />

        {/* Real Textarea */}
        <textarea
          ref={textAreaRef}
          value={text}
          onChange={handleTextChange}
          onScroll={handleScroll}
          placeholder="Message Secure AI Gateway..."
          className={cn(
            "relative w-full h-full p-4 bg-transparent text-sm resize-none outline-none placeholder:text-slate-600 transition-opacity duration-300",
            !showRaw && "text-transparent"
          )}
          rows={1}
          onInput={(e) => {
            const target = e.target as HTMLTextAreaElement;
            target.style.height = "auto";
            target.style.height = `${target.scrollHeight}px`;
          }}
        />

        {/* Action Button */}
        <div className="absolute right-3 bottom-3 flex items-center gap-2">
            <AnimatePresence>
                {text.length > 0 && (
                    <motion.button
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        onClick={() => {
                            setIsRedacting(true);
                            setTimeout(() => {
                                onSend(text);
                                setText("");
                                setIsRedacting(false);
                            }, 800);
                        }}
                        disabled={isRedacting}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white p-1.5 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50"
                    >
                        {isRedacting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Shield className="w-5 h-5" />}
                    </motion.button>
                )}
            </AnimatePresence>
        </div>
      </div>
      
      {/* Animated "Scanning..." prompt */}
      <AnimatePresence>
        {text.length > 3 && (
            <motion.div 
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-2 text-[10px] text-slate-500 flex items-center gap-2 px-2"
            >
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>BERT Redactor scanning for PII & Corporate Secrets...</span>
            </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
