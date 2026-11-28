"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  redacted?: boolean | { [type: string]: number };
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

interface ChatContextValue {
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeSession: ChatSession | null;
  newSession: () => ChatSession;
  selectSession: (id: string) => void;
  deleteSession: (id: string) => void;
  addMessage: (msg: ChatMessage) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

const STORAGE_KEY = "shield_chat_sessions";
const MAX_SESSIONS = 50;

function loadFromStorage(): ChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveToStorage(sessions: ChatSession[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {}
}

function titleFromMessages(messages: ChatMessage[]): string {
  const first = messages.find(m => m.role === "user");
  if (!first) return "New Session";
  return first.content.slice(0, 42) + (first.content.length > 42 ? "…" : "");
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const stored = loadFromStorage();
      if (stored.length > 0) {
        setSessions(stored);
        setActiveSessionId(stored[0].id);
      } else {
        // Create the first session automatically
        const first = makeSession();
        setSessions([first]);
        setActiveSessionId(first.id);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function makeSession(): ChatSession {
    return {
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: "New Session",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  const newSession = useCallback((): ChatSession => {
    const session = makeSession();
    setSessions(prev => {
      const updated = [session, ...prev].slice(0, MAX_SESSIONS);
      saveToStorage(updated);
      return updated;
    });
    setActiveSessionId(session.id);
    return session;
  }, []);

  const selectSession = useCallback((id: string) => {
    setActiveSessionId(id);
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id);
      saveToStorage(updated);
      return updated;
    });
    setActiveSessionId(prev => {
      if (prev !== id) return prev;
      const remaining = sessions.filter(s => s.id !== id);
      return remaining[0]?.id ?? null;
    });
  }, [sessions]);

  const addMessage = useCallback((msg: ChatMessage) => {
    setSessions(prev => {
      const updated = prev.map(s => {
        if (s.id !== activeSessionId) return s;
        const newMessages = [...s.messages, msg];
        return {
          ...s,
          messages: newMessages,
          title: titleFromMessages(newMessages),
          updatedAt: Date.now(),
        };
      });
      // Re-sort: most recently updated first
      updated.sort((a, b) => b.updatedAt - a.updatedAt);
      saveToStorage(updated);
      return updated;
    });
  }, [activeSessionId]);

  const activeSession = sessions.find(s => s.id === activeSessionId) ?? null;

  return (
    <ChatContext.Provider value={{ sessions, activeSessionId, activeSession, newSession, selectSession, deleteSession, addMessage }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChatContext must be used within ChatProvider");
  return ctx;
}
