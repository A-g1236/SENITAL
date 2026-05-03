"use client";

import React, { Suspense, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { toast, Toaster } from "sonner";

import { useAuth } from "@/lib/AuthContext";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBER_EMAIL_KEY = "shield_last_email";
const REMEMBER_FLAG_KEY = "shield_remember_me";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" fill="#EA4335" />
    </svg>
  );
}

function MicrosoftIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="9" height="9" fill="#00A4EF" rx="1" />
      <rect x="13" y="2" width="9" height="9" fill="#107C10" rx="1" />
      <rect x="2" y="13" width="9" height="9" fill="#FFB900" rx="1" />
      <rect x="13" y="13" width="9" height="9" fill="#D83B01" rx="1" />
    </svg>
  );
}

function OktaIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
      <circle cx="12" cy="12" r="4" fill="currentColor" />
    </svg>
  );
}

function SAMLIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="7" width="16" height="10" rx="2" />
      <path d="M8 12h8M11 9v6" />
    </svg>
  );
}

function Spinner({ className }: { className?: string }) {
  return <div className={`h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white ${className ?? ""}`} aria-hidden="true" />;
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session: authSession, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const initialResetToken = searchParams?.get("reset_token") ?? "";
  const initialResetEmail = searchParams?.get("reset_email") ?? "";
  const [resetMode, setResetMode] = useState<"login" | "forgot" | "reset">(
    initialResetToken ? "reset" : (searchParams?.get("forgot") === "1" ? "forgot" : "login"),
  );
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [remember, setRemember] = useState(false);

  React.useEffect(() => {
    if (initialResetEmail) setEmail(initialResetEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
      const savedFlag = localStorage.getItem(REMEMBER_FLAG_KEY) === "1";
      if (savedFlag && savedEmail) {
        setEmail(savedEmail);
        setRemember(true);
      }
    } catch {
      // Ignore unavailable storage.
    }
  }, []);

  React.useEffect(() => {
    if (!authLoading && authSession) {
      if (authSession.role === "employee") router.push("/chat");
      else if (authSession.role) router.push("/admin");
    }
  }, [authSession, authLoading, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) {
      setError("Please enter both email and password.");
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: email, password, remember }),
      });

      let data;
      try { data = await res.json(); } catch { data = null; }

      if (res.status === 429) throw new Error("Too many attempts. Please wait a minute and try again.");
      if (res.status >= 500) throw new Error("Server unreachable. Please try again shortly.");
      if (!res.ok) throw new Error(data?.detail || "Invalid credentials");
      if (!data || !data.role) throw new Error("Invalid session response from server");

      try {
        if (remember) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email);
          localStorage.setItem(REMEMBER_FLAG_KEY, "1");
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
          localStorage.removeItem(REMEMBER_FLAG_KEY);
        }
      } catch {
        // Ignore storage errors.
      }

      router.push(data.role === "employee" ? "/chat" : "/admin");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleSSO = (provider: string) => {
    toast(`${provider} SSO is not enabled for this workspace.`, {
      description: "Connect this provider from the administrative console.",
    });
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!email) {
      setError("Please enter your email.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Request failed");
      if (data.token) {
        setResetToken(data.token);
        setResetMode("reset");
      } else if (data.sent) {
        setSuccess(data.message);
      } else {
        setError(data.message);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !resetToken || !password) {
      setError("Please fill all fields.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: resetToken, new_password: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Request failed");
      setResetMode("login");
      setPassword("");
      setError("");
      setSuccess("Password reset successfully. Please sign in.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const title = resetMode === "login" ? "Sign in to Sentinel" : resetMode === "forgot" ? "Recover access" : "Set a new password";
  const subtitle = resetMode === "login"
    ? "Access the administrative console and protected AI workspace."
    : resetMode === "forgot"
      ? "Enter your work email to start account recovery."
      : "Enter the recovery token and your new password.";

  return (
    <main className="sentinel-login-page min-h-screen overflow-hidden bg-[#0b0e15] text-[#e1e2ec]">
      <Toaster theme="dark" position="top-right" />
      <div className="relative min-h-screen">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(77,142,255,0.20),transparent_32%),radial-gradient(circle_at_78%_18%,rgba(255,183,134,0.12),transparent_30%),linear-gradient(135deg,#0b0e15_0%,#10131a_46%,#191b23_100%)]" />
        <div
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage: "linear-gradient(rgba(173,198,255,.20) 1px, transparent 1px), linear-gradient(90deg, rgba(173,198,255,.20) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="relative z-10 mx-auto grid min-h-screen max-w-7xl grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="sentinel-login-brand hidden min-h-screen flex-col justify-between border-r border-white/10 px-10 py-9 lg:flex xl:px-14">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded bg-[#4d8eff] text-white shadow-[0_0_30px_rgba(77,142,255,.35)]">
                <ShieldCheck size={22} />
              </div>
              <div>
                <div className="text-xl font-black tracking-tight text-white">SENTINEL</div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#adc6ff]/80">Vigilance Engine</div>
              </div>
            </div>

            <div className="max-w-xl">
              <div className="mb-6 inline-flex items-center gap-2 rounded border border-[#adc6ff]/20 bg-[#adc6ff]/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#adc6ff]">
                <Sparkles size={14} /> Enterprise endpoint command center
              </div>
              <h1 className="text-5xl font-black leading-[1.02] tracking-tight text-white xl:text-6xl">
                Security operations with clean signal.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#c2c6d6]">
                Sentinel unifies endpoint telemetry, policy enforcement, AI-DLP events, and incident response into one high-control administrative surface.
              </p>

              <div className="mt-10 grid grid-cols-3 gap-3">
                <Metric label="Coverage" value="10K+" />
                <Metric label="Latency" value="<1s" />
                <Metric label="Uptime" value="99.9%" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-sm text-[#c2c6d6]">
              <TrustItem icon={LockKeyhole} label="Zero-trust access" />
              <TrustItem icon={Server} label="Fleet telemetry" />
              <TrustItem icon={BadgeCheck} label="Audit evidence" />
            </div>
          </section>

          <section className="sentinel-login-auth flex min-h-screen items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[460px]"
            >
              <div className="mb-8 flex items-center gap-3 lg:hidden">
                <div className="flex h-10 w-10 items-center justify-center rounded bg-[#4d8eff] text-white">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <div className="text-xl font-black tracking-tight text-white">SENTINEL</div>
                  <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#adc6ff]/80">Vigilance Engine</div>
                </div>
              </div>

              <div className="sentinel-login-card rounded-lg border border-white/10 bg-[#10131a]/90 p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#8c909f]">Secure workspace</p>
                    <h2 className="text-2xl font-bold tracking-tight text-white">{title}</h2>
                    <p className="mt-2 text-sm leading-6 text-[#c2c6d6]">{subtitle}</p>
                  </div>
                  <div className="hidden h-11 w-11 items-center justify-center rounded border border-[#adc6ff]/20 bg-[#adc6ff]/10 text-[#adc6ff] sm:flex">
                    <KeyRound size={20} />
                  </div>
                </div>

                {(resetMode === "forgot" || resetMode === "reset") && (
                  <button
                    onClick={() => { setResetMode("login"); setError(""); setSuccess(""); }}
                    className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-[#adc6ff] hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4 rotate-180" />
                    Back to sign in
                  </button>
                )}

                {error && (
                  <Notice tone="error" icon={AlertCircle}>{error}</Notice>
                )}
                {success && (
                  <Notice tone="success" icon={CheckCircle}>{success}</Notice>
                )}

                {resetMode === "login" && (
                  <form onSubmit={handleLogin} className="space-y-4" suppressHydrationWarning>
                    <FieldLabel htmlFor="email">Email address</FieldLabel>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@company.com"
                      autoComplete="email"
                      className="h-12 w-full rounded border border-white/10 bg-[#0b0e15] px-3.5 text-sm text-white outline-none transition focus:border-[#adc6ff] focus:ring-2 focus:ring-[#adc6ff]/15 placeholder:text-[#8c909f]"
                      suppressHydrationWarning
                    />

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <FieldLabel htmlFor="password">Password</FieldLabel>
                        <button type="button" onClick={() => setResetMode("forgot")} className="text-sm font-medium text-[#adc6ff] hover:text-white">
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          autoComplete="current-password"
                          className="h-12 w-full rounded border border-white/10 bg-[#0b0e15] px-3.5 pr-11 text-sm text-white outline-none transition focus:border-[#adc6ff] focus:ring-2 focus:ring-[#adc6ff]/15 placeholder:text-[#8c909f]"
                          suppressHydrationWarning
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#8c909f] hover:bg-white/5 hover:text-white"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </div>

                    <label className="flex cursor-pointer select-none items-center gap-2.5 text-sm text-[#c2c6d6]">
                      <span className="relative flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                          className="peer h-4 w-4 appearance-none rounded border border-white/15 bg-[#0b0e15] transition checked:border-[#4d8eff] checked:bg-[#4d8eff] focus:outline-none focus:ring-2 focus:ring-[#adc6ff]/15"
                        />
                        <Check className="pointer-events-none absolute h-3 w-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} />
                      </span>
                      Keep this device signed in
                    </label>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded bg-[#adc6ff] px-4 text-sm font-bold text-[#002e6a] transition hover:bg-[#4d8eff] hover:text-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? <Spinner /> : "Enter console"}
                      {!loading && <ArrowRight size={17} />}
                    </button>
                  </form>
                )}

                {resetMode === "forgot" && (
                  <form onSubmit={handleForgotPassword} className="space-y-4" suppressHydrationWarning>
                    <FieldLabel htmlFor="forgot-email">Email address</FieldLabel>
                    <input
                      id="forgot-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@company.com"
                      className="h-12 w-full rounded border border-white/10 bg-[#0b0e15] px-3.5 text-sm text-white outline-none transition focus:border-[#adc6ff] focus:ring-2 focus:ring-[#adc6ff]/15 placeholder:text-[#8c909f]"
                      suppressHydrationWarning
                    />
                    <button
                      type="submit"
                      disabled={loading || !!success}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded bg-[#adc6ff] px-4 text-sm font-bold text-[#002e6a] transition hover:bg-[#4d8eff] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? <Spinner /> : success ? "Recovery email sent" : "Send recovery link"}
                    </button>
                  </form>
                )}

                {resetMode === "reset" && (
                  <form onSubmit={handleResetPassword} className="space-y-4" suppressHydrationWarning>
                    <div className="rounded border border-white/10 bg-[#0b0e15] p-3">
                      <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8c909f]">Recovery token</div>
                      <div className="break-all font-mono text-xs text-[#adc6ff]">{resetToken}</div>
                    </div>
                    <FieldLabel htmlFor="reset-token">Token</FieldLabel>
                    <input
                      id="reset-token"
                      type="text"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="h-12 w-full rounded border border-white/10 bg-[#0b0e15] px-3.5 font-mono text-sm text-white outline-none transition focus:border-[#adc6ff] focus:ring-2 focus:ring-[#adc6ff]/15"
                      suppressHydrationWarning
                    />
                    <FieldLabel htmlFor="new-password">New password</FieldLabel>
                    <input
                      id="new-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="h-12 w-full rounded border border-white/10 bg-[#0b0e15] px-3.5 text-sm text-white outline-none transition focus:border-[#adc6ff] focus:ring-2 focus:ring-[#adc6ff]/15 placeholder:text-[#8c909f]"
                      suppressHydrationWarning
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded bg-[#adc6ff] px-4 text-sm font-bold text-[#002e6a] transition hover:bg-[#4d8eff] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? <Spinner /> : "Set new password"}
                    </button>
                  </form>
                )}

                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8c909f]">Single sign-on</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <SSOButton label="Google" onClick={() => handleSSO("Google")} icon={<GoogleIcon className="h-4 w-4" />} />
                  <SSOButton label="Microsoft" onClick={() => handleSSO("Microsoft")} icon={<MicrosoftIcon className="h-4 w-4" />} />
                  <SSOButton label="Okta" onClick={() => handleSSO("Okta")} icon={<OktaIcon className="h-4 w-4" />} />
                  <SSOButton label="SAML" onClick={() => handleSSO("SAML")} icon={<SAMLIcon className="h-4 w-4" />} />
                </div>

                {resetMode === "login" && (
                  <button
                    onClick={() => router.push("/signup")}
                    className="mt-6 flex w-full items-center justify-center gap-2 text-sm font-medium text-[#adc6ff] hover:text-white"
                  >
                    Create a tenant workspace <ArrowRight size={15} />
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] uppercase tracking-[0.12em] text-[#8c909f]">
                <span>SOC2 ready</span>
                <span className="h-1 w-1 rounded-full bg-[#424754]" />
                <span>TLS enforced</span>
                <span className="h-1 w-1 rounded-full bg-[#424754]" />
                <span>Audit logged</span>
              </div>
            </motion.div>
          </section>
        </div>
      </div>
    </main>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-[#e1e2ec]">
      {children}
    </label>
  );
}

function Notice({ tone, icon: Icon, children }: { tone: "error" | "success"; icon: React.ComponentType<{ size?: number; className?: string }>; children: React.ReactNode }) {
  const cls = tone === "error"
    ? "border-[#ffb4ab]/30 bg-[#ffb4ab]/10 text-[#ffb4ab]"
    : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mb-4 flex items-start gap-2.5 rounded border px-3.5 py-3 text-sm ${cls}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon size={17} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </motion.div>
  );
}

function SSOButton({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 items-center justify-center gap-2 rounded border border-white/10 bg-[#0b0e15] text-sm font-semibold text-[#c2c6d6] transition hover:border-[#adc6ff]/40 hover:bg-white/5 hover:text-white"
    >
      {icon}
      {label}
    </button>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-white/10 bg-white/[0.035] p-4">
      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8c909f]">{label}</div>
      <div className="mt-2 text-2xl font-black text-white">{value}</div>
    </div>
  );
}

function TrustItem({ icon: Icon, label }: { icon: React.ComponentType<{ size?: number; className?: string }>; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded border border-white/10 bg-white/[0.035] px-3 py-2">
      <Icon size={16} className="text-[#adc6ff]" />
      <span>{label}</span>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-[#0b0e15]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#adc6ff]/20 border-t-[#adc6ff]" />
      </div>
    }>
      <LoginPageInner />
    </Suspense>
  );
}
