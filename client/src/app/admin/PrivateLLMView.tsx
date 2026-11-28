"use client";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Plus, X, Wifi, WifiOff, Trash2, RefreshCw, Server, Cpu, HardDrive, Zap } from "lucide-react";
import { toast } from "sonner";
import { Panel, EmptyState, Skeleton } from "./components";
import { PrivateLLMDTO, apiFetch } from "../../lib/shared-types";

const ENGINES = [
  { id: "ollama", name: "Ollama", desc: "Most popular. Run models locally with one command.", port: "11434", endpoint: "http://localhost:11434" },
  { id: "lmstudio", name: "LM Studio", desc: "Desktop app with OpenAI-compatible server.", port: "1234", endpoint: "http://localhost:1234" },
  { id: "vllm", name: "vLLM", desc: "High-throughput GPU inference server.", port: "8000", endpoint: "http://localhost:8000" },
  { id: "llamacpp", name: "llama.cpp Server", desc: "Lightweight C++ inference. Low resource usage.", port: "8080", endpoint: "http://localhost:8080" },
  { id: "localai", name: "LocalAI", desc: "Drop-in OpenAI replacement. Supports many formats.", port: "8080", endpoint: "http://localhost:8080" },
  { id: "textgen", name: "Text Generation WebUI", desc: "Oobabooga. Web UI with API mode.", port: "5000", endpoint: "http://localhost:5000" },
  { id: "gpt4all", name: "GPT4All", desc: "Cross-platform desktop app with server mode.", port: "4891", endpoint: "http://localhost:4891" },
  { id: "jan", name: "Jan.ai", desc: "Open-source ChatGPT alternative. Local-first.", port: "1337", endpoint: "http://localhost:1337" },
  { id: "tgi", name: "HuggingFace TGI", desc: "Text Generation Inference. Production ready.", port: "8080", endpoint: "http://localhost:8080" },
  { id: "triton", name: "NVIDIA Triton", desc: "Enterprise GPU inference server.", port: "8001", endpoint: "http://localhost:8001" },
  { id: "custom", name: "Custom Endpoint", desc: "Any OpenAI-compatible API endpoint.", port: "", endpoint: "" },
];

const PURPOSES = [
  { id: "redaction", label: "PII Redaction", desc: "Replace sensitive data before forwarding to cloud LLMs" },
  { id: "classification", label: "Risk Classification", desc: "Classify prompt risk level before routing" },
  { id: "embedding", label: "Embedding / RAG", desc: "Generate embeddings for retrieval-augmented generation" },
  { id: "general", label: "General Inference", desc: "Use as a standalone local model for chat" },
];

export default function PrivateLLMView({ llms, loading, onRefresh }: {
  llms: PrivateLLMDTO[]; loading: boolean; onRefresh: () => void;
}) {
  const [showAddModal, setShowAddModal] = useState(false);

  const handleAdd = async (data: { name: string; engine: string; endpoint: string; model: string; purpose: string; maxTokens: number; contextWindow: number; gpuLayers: number }) => {
    try {
      await apiFetch("/api/v1/private-llms", { method: "POST", body: JSON.stringify(data) });
      toast.success("Private LLM Registered", { description: `${data.name} added. Testing connection...` });
      setShowAddModal(false);
      onRefresh();
    } catch (err) { toast.error("Failed to add LLM", { description: (err as Error).message }); }
  };

  const handleTest = async (id: string) => {
    try {
      const data = await apiFetch<{ llm: PrivateLLMDTO; message: string }>("/api/v1/private-llms", { method: "PATCH", body: JSON.stringify({ id, action: "test" }) });
      toast(data.message, { icon: data.llm.status === "connected" ? "🟢" : "🔴" });
      onRefresh();
    } catch (err) { toast.error("Connection test failed", { description: (err as Error).message }); }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/v1/private-llms?id=${id}`, { method: "DELETE" });
      toast.success("LLM Removed");
      onRefresh();
    } catch (err) { toast.error("Failed to remove", { description: (err as Error).message }); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <HardDrive className="w-3.5 h-3.5" />
          {loading ? "Loading..." : `${llms.length} Private LLM${llms.length !== 1 ? "s" : ""} Configured`}
        </div>
        <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500 transition-all cursor-pointer shadow-sm">
          <Plus className="w-3.5 h-3.5" />Connect Private LLM
        </button>
      </div>

      {/* Supported Engines Info */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-3">Supported Engines</div>
        <div className="flex flex-wrap gap-2">
          {ENGINES.filter(e => e.id !== "custom").map(e => (
            <span key={e.id} className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[10px] font-bold text-slate-600 dark:text-slate-300">{e.name}</span>
          ))}
        </div>
      </div>

      <Panel title="Connected Private LLMs" badge="ON-PREMISE" icon={<Server className="w-3.5 h-3.5" />}>
        {loading ? (
          <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
        ) : llms.length === 0 ? (
          <EmptyState icon={<Cpu className="w-6 h-6" />} title="No Private LLMs Connected" description="Connect a local model like Ollama or vLLM to process PII redaction entirely on your infrastructure. No data leaves your network." />
        ) : (
          <div className="space-y-3">
            {llms.map(llm => (
              <div key={llm.id} className="border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-all group">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={cn("w-2.5 h-2.5 rounded-full", llm.status === "connected" ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]" : llm.status === "testing" ? "bg-amber-500 animate-pulse" : "bg-slate-300")} />
                    <div>
                      <div className="text-[13px] font-bold text-slate-800">{llm.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{llm.engine} · {llm.model}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => handleTest(llm.id)} className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded text-[10px] font-bold hover:bg-blue-500/20 transition-all">
                      <RefreshCw className="w-3 h-3" />Test
                    </button>
                    <button onClick={() => handleDelete(llm.id)} className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded text-[10px] font-bold hover:bg-rose-500/20 transition-all">
                      <Trash2 className="w-3 h-3" />Remove
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-4 text-[10px]">
                  <div><span className="text-slate-400 font-bold uppercase tracking-wider">Endpoint</span><div className="font-mono text-slate-500 mt-0.5 truncate">{llm.endpoint}</div></div>
                  <div><span className="text-slate-400 font-bold uppercase tracking-wider">Purpose</span><div className="text-slate-500 mt-0.5 capitalize">{llm.purpose}</div></div>
                  <div><span className="text-slate-400 font-bold uppercase tracking-wider">Context</span><div className="font-mono text-slate-500 mt-0.5 tabular-nums">{llm.contextWindow != null ? llm.contextWindow.toLocaleString() : "—"}</div></div>
                  <div><span className="text-slate-400 font-bold uppercase tracking-wider">GPU Layers</span><div className="font-mono text-slate-500 mt-0.5 tabular-nums">{llm.gpuLayers ?? "—"}</div></div>
                  <div><span className="text-slate-400 font-bold uppercase tracking-wider">Latency</span><div className="font-mono text-slate-500 mt-0.5 tabular-nums">{llm.latencyMs ? `${llm.latencyMs}ms` : "—"}</div></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <AnimatePresence>{showAddModal && <AddLLMModal onClose={() => setShowAddModal(false)} onAdd={handleAdd} />}</AnimatePresence>
    </motion.div>
  );
}

function AddLLMModal({ onClose, onAdd }: { onClose: () => void; onAdd: (d: Record<string, unknown>) => void }) {
  const [engine, setEngine] = useState("ollama");
  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("http://localhost:11434");
  const [model, setModel] = useState("");
  const [purpose, setPurpose] = useState("redaction");
  const [maxTokens, setMaxTokens] = useState(4096);
  const [contextWindow, setContextWindow] = useState(8192);
  const [gpuLayers, setGpuLayers] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const selectedEngine = ENGINES.find(e => e.id === engine);

  const handleEngineChange = (id: string) => {
    setEngine(id);
    const eng = ENGINES.find(e => e.id === id);
    if (eng?.endpoint) setEndpoint(eng.endpoint);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !model) { toast.error("Please fill in name and model"); return; }
    setSubmitting(true);
    await onAdd({ name, engine: selectedEngine?.name || engine, endpoint, model, purpose, maxTokens, contextWindow, gpuLayers });
    setSubmitting(false);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} onClick={e => e.stopPropagation()} className="w-full max-w-lg bg-slate-50 border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-slate-50 z-10">
          <div><div className="text-sm font-bold text-slate-800">Connect Private LLM</div><div className="text-[10px] text-slate-400">All inference runs on your infrastructure.</div></div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Engine</label>
            <div className="grid grid-cols-3 gap-2 max-h-[200px] overflow-y-auto">
              {ENGINES.map(e => (
                <button key={e.id} type="button" onClick={() => handleEngineChange(e.id)} className={cn("px-3 py-2 rounded-lg text-left border transition-all",
                  engine === e.id ? "bg-slate-100 border-slate-300 text-slate-800" : "border-slate-200 text-slate-400 hover:text-slate-500 hover:border-slate-300"
                )}>
                  <div className="text-[11px] font-bold">{e.name}</div>
                  <div className="text-[9px] text-slate-400 mt-0.5 line-clamp-1">{e.desc}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Display Name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Local Llama 3" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300" /></div>
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Model ID</label>
              <input type="text" value={model} onChange={e => setModel(e.target.value)} placeholder="e.g. llama3.2:8b" className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300 font-mono" /></div>
          </div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Endpoint URL</label>
            <input type="text" value={endpoint} onChange={e => setEndpoint(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 placeholder-slate-400 outline-none focus:border-slate-300 font-mono" /></div>
          <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Purpose</label>
            <div className="grid grid-cols-2 gap-2">
              {PURPOSES.map(p => (
                <button key={p.id} type="button" onClick={() => setPurpose(p.id)} className={cn("px-3 py-2 rounded-lg text-left border transition-all",
                  purpose === p.id ? "bg-slate-100 border-slate-300" : "border-slate-200 text-slate-400 hover:border-slate-300"
                )}><div className="text-[11px] font-bold text-slate-700">{p.label}</div><div className="text-[9px] text-slate-400">{p.desc}</div></button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Max Tokens</label>
              <input type="number" value={maxTokens} onChange={e => setMaxTokens(+e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums" /></div>
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Context Window</label>
              <input type="number" value={contextWindow} onChange={e => setContextWindow(+e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums" /></div>
            <div><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">GPU Layers</label>
              <input type="number" value={gpuLayers} onChange={e => setGpuLayers(+e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-[12px] text-slate-800 outline-none focus:border-slate-300 font-mono tabular-nums" /></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-700 hover:border-slate-300 transition-all">Cancel</button>
            <button type="submit" disabled={submitting} className="flex-1 px-4 py-2.5 bg-emerald-500 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-400 transition-all disabled:opacity-50">
              {submitting ? "Connecting..." : "Connect LLM"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
