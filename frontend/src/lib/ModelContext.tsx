"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";

export type ModelType = "gpt-4o" | "claude-3-5" | "gemini-1.5" | "deepseek-v3";

interface ModelContextType {
  activeModel: ModelType;
  setActiveModel: (model: ModelType) => void;
  aggressionLevel: number;
}

const ModelContext = createContext<ModelContextType | undefined>(undefined);

export function ModelProvider({ children }: { children: ReactNode }) {
  const [activeModel, setActiveModel] = useState<ModelType>("gpt-4o");

  // Logic for the switcher sync: adjust cleaning aggression based on model
  const aggressionLevel = activeModel === "deepseek-v3" ? 2 : 4; // Lighter for code, stricter for chat

  return (
    <ModelContext.Provider value={{ activeModel, setActiveModel, aggressionLevel }}>
      {children}
    </ModelContext.Provider>
  );
}

export function useModel() {
  const context = useContext(ModelContext);
  if (!context) throw new Error("useModel must be used within ModelProvider");
  return context;
}
