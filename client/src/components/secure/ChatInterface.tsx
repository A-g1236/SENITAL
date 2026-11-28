"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useModel } from "@/lib/ModelContext";
import type { ModelType } from "@/lib/ModelContext";
import { useChatContext } from "@/lib/ChatContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/AuthContext";
import { secureFetch } from "@/lib/api";
import { Message } from "@/components/chat/Message";
import { Composer, type Attachment } from "@/components/chat/Composer";
import type { ChatMessage } from "@/lib/shared-types";
import { ThemeToggle } from "@/components/ThemeToggle";

export function ChatInterface() {
  const { activeModel, setActiveModel } = useModel();
  const { activeSession, activeSessionId, addMessage } = useChatContext();
  useAuth();
  const [inputText, setInputText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [detectedCount, setDetectedCount] = useState(0);
  const [availableModels, setAvailableModels] = useState<Array<{ id: string; name: string; latency: string }>>([]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const messages = useMemo(() => activeSession?.messages ?? [], [activeSession?.messages]);

  // Fetch models
  useEffect(() => {
    const fetchModels = async () => {
      try {
        const data = await secureFetch<{ models: Array<{ id: string; name: string; latency: number }> }>('/api/v1/models');
        const models = data.models.map((m) => ({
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
      }
    };
    window.addEventListener("shield:template", handler);
    return () => window.removeEventListener("shield:template", handler);
  }, []);

  // Live PII detection — scans both the prompt and any attached file contents.
  useEffect(() => {
    const piiRegex = /([a-z0-9._%+-]+@|sk-|Project |(\d{1,3}\.){3}\d{1,3})/gi;
    const haystack = inputText + "\n" + attachments.map(a => a.content).join("\n");
    const count = haystack.match(piiRegex)?.length ?? 0;
    const id = requestAnimationFrame(() => setDetectedCount(count));
    return () => cancelAnimationFrame(id);
  }, [inputText, attachments]);

  // Scroll to bottom when messages change
  useEffect(() => {
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
    return () => clearTimeout(timer);
  }, [messages]);

  // Scroll to bottom when switching sessions
  useEffect(() => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "auto" }), 50);
  }, [activeSessionId]);

  const handleSend = async () => {
    if ((!inputText.trim() && attachments.length === 0) || isScrubbing) return;
    setIsScrubbing(true);

    // Inline attachment contents into the message so the existing PII pipeline scans them.
    const filePreamble = attachments
      .map(a => `--- file: ${a.name} (${a.size} bytes) ---\n${a.content}\n--- end file ---`)
      .join("\n\n");
    const composed = filePreamble
      ? (inputText.trim() ? `${inputText.trim()}\n\n${filePreamble}` : filePreamble)
      : inputText;

    const userMsg: ChatMessage = { id: Date.now(), role: "user", content: composed };
    addMessage(userMsg);
    setInputText("");
    setAttachments([]);

    // Build history from current session + new message
    const history = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));

    try {
      // Simulate typing indicator for non-streaming backend
      setIsTyping(true);
      const data = await secureFetch("/api/v1/chat/completions", {
        method: "POST",
        body: JSON.stringify({ model: activeModel, messages: history }),
      }) as {
        choices?: Array<{ message?: { content?: string; redacted?: boolean | { [type: string]: number } } }>;
        redacted?: boolean | { [type: string]: number };
        blocked?: boolean;
        message?: string;
        detail?: string;
      };
      setIsTyping(false);

      const choiceMessage = data.choices?.[0]?.message;
      const content =
        choiceMessage?.content ??
        data.message ??
        data.detail ??
        (data.blocked ? "Request blocked by SENITAL DLP policy." : "No response returned from gateway.");
      const redacted = choiceMessage?.redacted ?? data.redacted;

      addMessage({
        id: Date.now() + 1,
        role: "assistant",
        content,
        redacted,
      });
    } catch (err) {
      setIsTyping(false);
      addMessage({
        id: Date.now() + 1,
        role: "assistant",
        content: err instanceof Error && err.message ? err.message : "Connection refused. Secure gateway unavailable.",
      });
    } finally {
      setIsScrubbing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-background overflow-hidden">
      {/* Header */}
      <header className="h-14 border-b border-border bg-background flex items-center justify-between px-6 z-30">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-foreground">SENITAL</span>
          <span className="text-[11px] text-muted-foreground/70 hidden sm:inline">Secure AI Workspace</span>
        </div>
        <div className="flex items-center gap-2">
          <Select value={activeModel} onValueChange={(val) => setActiveModel(val as ModelType)}>
            <SelectTrigger className="w-44 h-8 text-sm bg-background border-border hover:bg-muted">
              <SelectValue placeholder="Select model" />
            </SelectTrigger>
            <SelectContent className="bg-background border-border">
              {availableModels.map(m => (
                <SelectItem key={m.id} value={m.id} className="text-sm">
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ThemeToggle className="h-8 w-8 p-0" />
        </div>
      </header>

      {/* Messages Area - Centered max-width container */}
      <div className="flex-1 overflow-y-auto scroll-smooth">
        <div className="max-w-3xl mx-auto px-4 py-8">
          {messages.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center justify-center min-h-[60vh] text-center"
            >
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground mb-3">
                How can I help you today?
              </h1>
              <p className="text-sm text-muted-foreground max-w-md">
                Every prompt is screened on-device. Sensitive data is redacted locally before leaving your network.
              </p>
            </motion.div>
          )}

          <div className="space-y-6 pb-32">
            <AnimatePresence mode="popLayout">
              {messages.map(m => (
                <Message
                  key={m.id}
                  role={m.role}
                  content={m.content}
                  redacted={m.redacted}
                  createdAt={m.id}
                />
              ))}
              {isTyping && (
                <Message
                  role="assistant"
                  content=""
                  isTyping={true}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
        <div ref={messagesEndRef} />
      </div>

      {/* Composer - Fixed bottom area with proper spacing */}
      <div className="composer-container">
        <div className="composer-wrapper">
          <Composer
            value={inputText}
            onChange={setInputText}
            onSend={handleSend}
            disabled={isScrubbing}
            detectedCount={detectedCount}
            attachments={attachments}
            onAttachmentsChange={setAttachments}
          />
        </div>
      </div>
    </div>
  );
}
