"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const MODELS = [
  { id: "gpt-4o", name: "ChatGPT", provider: "OpenAI", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
  { id: "claude-3-5", name: "Claude 3.5", provider: "Anthropic", color: "bg-orange-500/20 text-orange-400 border-orange-500/30" },
  { id: "gemini-1.5", name: "Gemini", provider: "Google", color: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  { id: "deepseek-v3", name: "DeepSeek", provider: "DeepSeek", color: "bg-purple-500/20 text-purple-400 border-purple-500/30" },
];

export default function ModelSelector() {
  const [activeModel, setActiveModel] = useState(MODELS[0].id);

  return (
    <div className="flex items-center gap-1.5 p-1 bg-slate-900/80 backdrop-blur-md border border-slate-800 rounded-full w-fit">
      {MODELS.map((model) => {
        const isActive = activeModel === model.id;
        
        return (
          <button
            key={model.id}
            onClick={() => setActiveModel(model.id)}
            className="relative px-3 py-1.5 text-xs font-semibold rounded-full overflow-hidden transition-all duration-300"
          >
            <span className={cn(
              "relative z-10 flex items-center gap-2",
              isActive ? "text-white" : "text-slate-500 hover:text-slate-300"
            )}>
              {/* Mock Logo Icon */}
              <div className={cn(
                "w-2 h-2 rounded-full",
                isActive ? "bg-white shadow-[0_0_8px_white]" : "bg-slate-700"
              )} />
              {model.name}
            </span>
            
            {isActive && (
              <motion.div
                layoutId="active-pill"
                className="absolute inset-0 bg-indigo-600 rounded-full z-0 shadow-lg shadow-indigo-600/20"
                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
