"use client";

import React, { useState } from "react";
import { Shield, ArrowRight, Eye, EyeOff, AlertCircle, Lock, Fingerprint, CheckCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";

// ── SSO Provider SVG Icons (pixel-perfect brand marks) ──
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" fill="#EA4335"/>
    </svg>
  );
}

function MicrosoftIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <rect x="1" y="1" width="10" height="10" fill="#F25022"/>
      <rect x="13" y="1" width="10" height="10" fill="#7FBA00"/>
      <rect x="1" y="13" width="10" height="10" fill="#00A4EF"/>
      <rect x="13" y="13" width="10" height="10" fill="#FFB900"/>
    </svg>
  );
}

function OktaIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="#00297A" strokeWidth="2.5" fill="none"/>
      <circle cx="12" cy="12" r="4" fill="#00297A"/>
    </svg>
  );
}

function SAMLIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 12h8M12 9v6"/>
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { session: authSession, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [ssoLoading, setSsoLoading] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState<"login" | "forgot" | "reset">("login");
  const [resetToken, setResetToken] = useState("");

  // Auto-redirect if already logged in
  React.useEffect(() => {
    if (!authLoading && authSession) {
      if (authSession.role === "employee") {
        router.push("/chat");
      } else if (authSession.role) {
        router.push("/admin");
      }
    }
  }, [authSession, authLoading, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) { setError("Please enter both email and password."); return; }
    setLoading(true);
    
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: email, password })
      });
      
      let data;
      try { data = await res.json(); } catch { data = null; }
      
      if (!res.ok) {
        throw new Error(data?.detail || "Invalid credentials");
      }

      if (!data || !data.role) {
        throw new Error("Invalid session response from server");
      }
      
      if (data.role === "employee") {
        router.push("/chat");
      } else {
        router.push("/admin");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!email) { setError("Please enter your email."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Request failed");

      if (data.token) {
        // Dev mode: SMTP not configured, token returned directly
        setResetToken(data.token);
        setResetMode("reset");
      } else if (data.sent) {
        // Production mode: email was sent
        setSuccess(data.message);
      } else {
        setError(data.message);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !resetToken || !password) { setError("Please fill all fields."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: resetToken, new_password: password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Request failed");
      
      setResetMode("login");
      setPassword("");
      setError("");
      alert("Password reset successfully. Please sign in.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex relative overflow-hidden font-sans">
      {/* Animated Scan Beam */}
      <motion.div 
        animate={{ y: ["0%", "100%", "0%"] }}
        transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 z-0 opacity-[0.03] pointer-events-none"
        style={{ background: "linear-gradient(to bottom, transparent, #10b981, transparent)", height: "20%" }}
      />

      {/* ═══ LEFT PANEL — Branding ═══ */}
      <div className="hidden lg:flex lg:w-[480px] xl:w-[540px] flex-col justify-between relative bg-zinc-900/30 border-r border-zinc-800/50">
        {/* Background effects */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.15)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.15)_1px,transparent_1px)] bg-[size:48px_48px]" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-emerald-500/[0.03] rounded-full blur-[100px]" />

        <div className="relative z-10 p-10 flex-1 flex flex-col justify-center">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.3)]">
              <Shield className="w-6 h-6 text-zinc-950" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-zinc-100">SHIELD<span className="text-emerald-500">.ai</span></span>
              <div className="text-[10px] text-zinc-600 font-bold uppercase tracking-[0.15em]">Secure AI Gateway</div>
            </div>
          </div>

          {/* Value Prop */}
          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-zinc-100 leading-tight mb-4">
            Enterprise AI.<br />
            <span className="text-emerald-400">Zero data leakage.</span>
          </h2>
          <p className="text-[14px] text-zinc-500 leading-relaxed max-w-sm mb-10">
            Every prompt is scanned by our on-premise BERT NER engine. PII, credentials, and proprietary data are redacted before reaching any cloud LLM.
          </p>

          {/* Trust Badges */}
          <div className="space-y-3">
            {[
              { label: "GDPR, HIPAA, SOC 2 Compliant", icon: "🛡️" },
              { label: "On-premise redaction — zero external calls", icon: "🔒" },
              { label: "Multi-model proxy with kill switches", icon: "⚡" },
            ].map((b, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.15 }}
                className="flex items-center gap-3 text-[12px] text-zinc-400"
              >
                <span className="text-base">{b.icon}</span>
                {b.label}
              </motion.div>
            ))}
          </div>
        </div>

        <div className="relative z-10 p-10 border-t border-zinc-800/50">
          <p className="text-[10px] text-zinc-700">
            © 2026 Shield.ai — No data leaves your infrastructure.
          </p>
        </div>
      </div>

      {/* ═══ RIGHT PANEL — Login Form ═══ */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 relative">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.08)_1px,transparent_1px)] bg-[size:32px_32px]" />
        <div className="absolute top-1/4 right-1/4 w-[300px] h-[300px] bg-emerald-500/[0.025] rounded-full blur-[80px]" />

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[400px] relative z-20"
        >
          {/* Glassmorphism Card */}
          <div className="absolute inset-0 bg-zinc-900/40 backdrop-blur-2xl border border-zinc-800/50 rounded-2xl -m-6 -z-10 shadow-[0_0_50px_rgba(0,0,0,0.5)]" />
          
          <div className="relative">
          {/* Mobile logo */}
          <div className="flex items-center justify-center gap-3 mb-8 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.3)]">
              <Shield className="w-6 h-6 text-zinc-950" />
            </div>
            <span className="text-lg font-bold tracking-tight text-zinc-100">SHIELD<span className="text-emerald-500">.ai</span></span>
          </div>

          {/* Header */}
          <div className="mb-6">
            <h1 className="text-xl font-bold text-zinc-100 tracking-tight">
              {resetMode === "login" ? "Welcome back" : resetMode === "forgot" ? "Account Recovery" : "Reset Password"}
            </h1>
            <p className="text-[13px] text-zinc-500 mt-1">
              {resetMode === "login" ? "Sign in to access the secure AI gateway." : resetMode === "forgot" ? "Enter your email to receive a recovery link." : "Enter your recovery token and new password."}
            </p>
          </div>

          {resetMode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4" suppressHydrationWarning>

            {error && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 px-3 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                <span className="text-[11px] text-rose-400 font-semibold">{error}</span>
              </motion.div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5">Email address</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="name@company.com" autoComplete="email"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all"
                suppressHydrationWarning
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-semibold text-zinc-500">Password</label>
                <button type="button" onClick={() => setResetMode("forgot")} className="text-[10px] font-semibold text-emerald-500/70 hover:text-emerald-400 transition-colors">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" autoComplete="current-password"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 pr-10 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all"
                  suppressHydrationWarning
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 text-zinc-950 rounded-lg text-[13px] font-bold hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.15)] disabled:opacity-50">
              {loading ? <Spinner dark /> : "Sign in to Gateway"}
            </button>

            <div className="flex items-center justify-center pt-2">
              <button 
                type="button" 
                onClick={() => router.push("/signup")}
                className="text-[12px] text-zinc-500 hover:text-emerald-400 transition-colors flex items-center justify-center gap-1.5 group"
              >
                <span>New organization?</span>
                <span className="font-bold text-zinc-400 group-hover:text-emerald-400 flex items-center gap-0.5">
                  Sign up <ArrowRight className="w-3 h-3" />
                </span>
              </button>
            </div>
          </form>
          )}

          {resetMode === "forgot" && (
            <form onSubmit={handleForgotPassword} className="space-y-4" suppressHydrationWarning>
              {error && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 px-3 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                  <span className="text-[11px] text-rose-400 font-semibold">{error}</span>
                </motion.div>
              )}
              {success && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 px-3 py-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span className="text-[11px] text-emerald-400 font-semibold">{success}</span>
                </motion.div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5">Email address</label>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all"
                  suppressHydrationWarning
                />
              </div>

              <button type="submit" disabled={loading || !!success}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 text-zinc-950 rounded-lg text-[13px] font-bold hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.15)] disabled:opacity-50">
                {loading ? <Spinner dark /> : success ? "Email Sent" : "Send Recovery Link"}
              </button>

              <button type="button" onClick={() => { setResetMode("login"); setSuccess(""); setError(""); }}
                className="w-full mt-2 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors text-center">
                Back to Sign in
              </button>
            </form>
          )}

          {resetMode === "reset" && (
            <form onSubmit={handleResetPassword} className="space-y-4" suppressHydrationWarning>
              {error && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 px-3 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                  <span className="text-[11px] text-rose-400 font-semibold">{error}</span>
                </motion.div>
              )}
              
              <div className="p-3 bg-zinc-900 border border-emerald-500/20 rounded-lg mb-4">
                <span className="block text-[10px] text-zinc-500 uppercase font-bold tracking-wider mb-1">Simulated Email Token</span>
                <span className="text-[12px] font-mono text-emerald-400 break-all">{resetToken}</span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5">Validation Token</label>
                <input
                  type="text" value={resetToken} onChange={e => setResetToken(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all font-mono"
                  suppressHydrationWarning
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5">New Password</label>
                <input
                  type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all"
                  suppressHydrationWarning
                />
              </div>

              <button type="submit" disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 text-zinc-950 rounded-lg text-[13px] font-bold hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.15)] disabled:opacity-50">
                {loading ? <Spinner dark /> : "Set New Password"}
              </button>
            </form>
          )}

          {/* Footer */}
          <p className="text-center text-[10px] text-zinc-800 mt-6">
            By signing in, you agree to the <span className="text-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors">Terms of Service</span> and <span className="text-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors">Privacy Policy</span>.
          </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Spinner({ dark }: { dark?: boolean }) {
  return <div className={`w-4 h-4 border-2 rounded-full animate-spin ${dark ? "border-zinc-950/30 border-t-zinc-950" : "border-zinc-600/30 border-t-zinc-400"}`} />;
}
