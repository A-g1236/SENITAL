"use client";

import React, { useState, useEffect } from "react";
import { Shield, ArrowRight, Lock, Loader2, Globe, Building2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";


export function TenantPrompt({ onComplete }: { onComplete: (orgId: string) => void }) {
  const [orgId, setOrgId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId.trim()) return;

    setLoading(true);
    setError("");

    try {
      if (typeof window !== 'undefined' && (window as Window & { __TAURI__?: unknown }).__TAURI__) {
        console.log("Initializing tenant sidecar for:", orgId);
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("init_tenant", { orgId: orgId.trim() });
      }
      
      localStorage.setItem("shield_org_id", orgId.trim());
      onComplete(orgId.trim());
    } catch (err: unknown) {
      console.error("Failed to initialize tenant:", err);
      setError(err instanceof Error ? err.message : "Failed to initialize secure environment.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background px-6 font-sans">
      {/* Background scanline effect */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(16,185,129,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.03)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/5 rounded-full blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md relative"
      >
        <div className="absolute inset-0 bg-card/60 backdrop-blur-2xl border border-border rounded-2xl -m-6 -z-10 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)]" />

        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
            <Shield className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight mb-2">Initialize Secure Environment</h1>
          <p className="text-sm text-muted-foreground max-w-[280px] mx-auto">
            Enter your Organization ID to establish a locally isolated, encrypted database instance.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
              <Building2 className="w-4 h-4" />
            </div>
            <input
              type="text"
              autoFocus
              value={orgId}
              onChange={(e) => setOrgId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
              placeholder="organization-id"
              className="w-full bg-background border border-border rounded-lg pl-10 pr-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-all font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !orgId.trim()}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-500 text-primary-foreground rounded-lg text-sm font-black uppercase tracking-widest hover:bg-emerald-400 transition-all disabled:opacity-50 disabled:grayscale group"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                Connect Infrastructure
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </button>

          {error && (
            <p className="text-[11px] text-rose-500 font-bold uppercase tracking-wider text-center pt-2">
              Error :: {error}
            </p>
          )}
        </form>

        <div className="mt-8 pt-6 border-t border-border flex items-center justify-between">
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
            <Lock className="w-3 h-3" />
            Zero-Trust Isolation
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
            <Globe className="w-3 h-3" />
            Air-Gapped Ready
          </div>
        </div>
      </motion.div>
    </div>
  );
}
