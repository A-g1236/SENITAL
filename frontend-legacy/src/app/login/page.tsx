"use client";

import React, { useState } from "react";
import { Shield, Eye, EyeOff, AlertCircle, Lock } from "lucide-react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Spinner() {
  return <div className="w-4 h-4 border-2 rounded-full animate-spin border-white/30 border-t-white" />;
}

export default function LoginPage() {
  const router = useRouter();
  const { login, session, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("admin@sentinel.local");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (!authLoading && session) router.push("/admin");
  }, [authLoading, session, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!EMAIL_REGEX.test(email)) return setError("Enter a valid email address.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    setLoading(true);
    try {
      await login(email, password);
      router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left brand panel */}
      <div className="lg:w-[480px] bg-slate-900 text-white flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative z-10 p-10 lg:p-14 flex-1 flex flex-col">
          <div className="flex items-center gap-3 mb-14">
            <div className="w-10 h-10 rounded-lg bg-white text-slate-900 flex items-center justify-center">
              <Shield className="w-6 h-6" strokeWidth={2.5} />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight">
                SENTINEL
              </span>
              <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400 mt-0.5">
                Shadow AI Detection
              </div>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center">
            <h2 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight mb-3">
              Stop sensitive data
              <br />
              <span className="text-emerald-400">from leaking to AI.</span>
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              Real-time detection across endpoints, networks, and applications.
              Block PII, secrets, and source code before it reaches an
              unauthorized AI service.
            </p>

            <div className="mt-10 space-y-3 text-xs text-slate-300">
              {[
                "PII detection across 14+ pattern types",
                "Cross-platform endpoint agents",
                "Real-time policy enforcement",
                "GDPR / HIPAA / SOC2 audit trail",
              ].map((b, i) => (
                <motion.div
                  key={b}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 + i * 0.08 }}
                  className="flex items-center gap-2.5"
                >
                  <span className="w-1 h-1 rounded-full bg-emerald-400" />
                  {b}
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10 p-10 lg:p-14 border-t border-white/10">
          <p className="text-[11px] text-slate-500">
            © 2026 Sentinel — Enterprise-grade DLP for the AI era.
          </p>
        </div>
      </div>

      {/* Right form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 bg-slate-50">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm"
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <div className="flex items-center justify-center gap-3 mb-8 lg:hidden">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <Shield className="w-6 h-6" />
              </div>
              <span className="text-base font-semibold tracking-tight">
                SENTINEL
              </span>
            </div>

            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight">
                Sign in to console
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Use your security operations credentials.
              </p>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2.5 px-3.5 py-2.5 mb-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full h-11 px-3.5 pr-11 rounded-lg border border-slate-200 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-lg bg-slate-900 text-white text-sm font-semibold transition-all hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
              >
                {loading ? <Spinner /> : "Sign in"}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-slate-100">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <Lock className="w-3 h-3" />
                Demo: admin@sentinel.local / sentinel123
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
