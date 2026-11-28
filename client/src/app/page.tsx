"use client";

import React, { useState, Suspense } from "react";
import { Shield, ArrowRight, Eye, EyeOff, AlertCircle, CheckCircle, Check } from "lucide-react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { toast, Toaster } from "sonner";

import { useAuth } from "@/lib/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBER_EMAIL_KEY = "shield_last_email";
const REMEMBER_FLAG_KEY = "shield_remember_me";

// ── SSO Provider SVG Icons (clean, minimal brand marks) ──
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
  return <div className={`w-4 h-4 border-2 rounded-full animate-spin border-border/30 border-t-primary ${className}`} aria-hidden="true" />;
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
    const id = requestAnimationFrame(() => {
      if (initialResetEmail) setEmail(initialResetEmail);
      try {
        const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
        const savedFlag = localStorage.getItem(REMEMBER_FLAG_KEY) === "1";
        if (savedFlag && savedEmail) {
          setEmail(savedEmail);
          setRemember(true);
        }
      } catch {
        // localStorage may be unavailable (private mode); ignore.
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const role = data?.user?.role || data?.role;
      if (!data || !role) throw new Error("Invalid session response from server");

      try {
        if (remember) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email);
          localStorage.setItem(REMEMBER_FLAG_KEY, "1");
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
          localStorage.removeItem(REMEMBER_FLAG_KEY);
        }
        if (data.access_token) {
          localStorage.setItem("access_token", data.access_token);
        }
      } catch { /* ignore storage errors */ }

      router.push(role === "employee" ? "/chat" : "/admin");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleSSO = (provider: string) => {
    toast(`${provider} SSO is not yet enabled for this workspace.`, {
      description: "Contact your administrator to configure this provider.",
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
      if (data.sent) {
        setSuccess(data.message);
      } else {
        setError(data.message || "Request failed");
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
    <div className="min-h-screen bg-background text-foreground flex items-stretch flex-col lg:flex-row relative">
      <Toaster theme="light" position="top-right" />
      <div className="absolute top-4 right-4 z-50">
        <ThemeToggle />
      </div>
      {/* ── LEFT PANEL — Branding ── */}
      <div className="lg:w-[480px] xl:w-[540px] bg-card border-r border-border flex flex-col justify-between relative">
        {/* Subtle pattern background */}
        <div className="absolute inset-0 opacity-40" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='0.03'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />

        <div className="relative z-10 p-10 lg:p-14 flex-1 flex flex-col">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-14">
            <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20">
              <Shield className="w-6 h-6" strokeWidth={2.5} />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-foreground font-heading">SENITAL<span className="text-primary">.ai</span></span>
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground mt-0.5">Enterprise AI Gateway</div>
            </div>
          </div>

          {/* Value Proposition */}
          <div className="flex-1 flex flex-col justify-center">
            <h2 className="text-[28px] lg:text-[36px] font-bold tracking-tight text-foreground leading-tight mb-3">
              Enterprise AI.<br />
              <span className="text-primary">Private by design.</span>
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              Every prompt is screened by on-premise privacy engines. Sensitive data is redacted locally before any external LLM call.
            </p>

            {/* Trust Indicators */}
            <div className="mt-10 space-y-3">
              {[
                { label: "GDPR & HIPAA Compliant", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></svg> },
                { label: "Zero data leaves your cloud", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg> },
                { label: "Multi-model with instant kill switch", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg> },
              ].map((b, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + i * 0.12 }}
                  className="flex items-center gap-2.5 text-xs text-muted-foreground"
                >
                  <span className="text-primary">{b.icon}</span>
                  {b.label}
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10 p-10 lg:p-14 border-t border-border bg-muted/30">
          <p className="text-[11px] text-muted-foreground/70">
            © 2026 SENITAL — Endpoint DLP &amp; Shadow AI Protection.
          </p>
        </div>
      </div>

      {/* ── RIGHT PANEL — Login Form ── */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm"
        >
          {/* Form Card */}
          <div className="bg-card border border-border rounded-2xl p-8 shadow-sm shadow-black/5">
            {/* Mobile Logo */}
            <div className="flex items-center justify-center gap-3 mb-8 lg:hidden">
              <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
                <Shield className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <span className="text-base font-semibold tracking-tight text-foreground font-heading">SENITAL<span className="text-primary">.ai</span></span>
            </div>

            {/* Header */}
            <div className="mb-6">
              <h1 className="text-xl font-semibold text-foreground tracking-tight">
                {resetMode === "login" && "Sign in"}
                {resetMode === "forgot" && "Account recovery"}
                {resetMode === "reset" && "Set new password"}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {resetMode === "login" && "Enter your credentials to access your workspace"}
                {resetMode === "forgot" && "We'll send reset instructions to your email"}
                {resetMode === "reset" && "Enter the recovery token and your new password"}
              </p>
            </div>

            {/* Reset Login */}
            {(resetMode === "forgot" || resetMode === "reset") && (
              <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={() => { setResetMode("login"); setError(""); setSuccess(""); }}
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
              >
                <ArrowRight className="w-3.5 h-3.5 -rotate-180" />
                Back to sign in
              </motion.button>
            )}

            {/* Error Alert */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2.5 px-3.5 py-2.5 mb-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            {/* Success Alert */}
            {success && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2.5 px-3.5 py-2.5 mb-4 rounded-lg bg-primary/10 border border-primary/20 text-primary text-sm"
                role="status"
              >
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{success}</span>
              </motion.div>
            )}

            {/* ── LOGIN FORM ── */}
            {resetMode === "login" && (
              <form onSubmit={handleLogin} className="space-y-4" suppressHydrationWarning>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-foreground/80 mb-1.5">
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    autoComplete="email"
                    className="w-full h-11 px-3.5 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    suppressHydrationWarning
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="password" className="block text-sm font-medium text-foreground/80">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setResetMode("forgot")}
                      className="text-sm text-primary hover:text-primary/80 transition-colors font-medium"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="w-full h-11 px-3.5 pr-11 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                      suppressHydrationWarning
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-0.5"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer select-none group">
                  <span className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={e => setRemember(e.target.checked)}
                      className="peer w-4 h-4 appearance-none rounded border border-input bg-background transition-colors checked:bg-primary checked:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    />
                    <Check className="pointer-events-none absolute w-3 h-3 text-primary-foreground opacity-0 peer-checked:opacity-100" strokeWidth={3} />
                  </span>
                  <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                    Keep me signed in for 30 days
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 flex items-center justify-center gap-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
                >
                  {loading ? <Spinner /> : "Sign in"}
                </button>
              </form>
            )}

            {/* ── FORGOT PASSWORD FORM ── */}
            {resetMode === "forgot" && (
              <form onSubmit={handleForgotPassword} className="space-y-4" suppressHydrationWarning>
                <div>
                  <label htmlFor="forgot-email" className="block text-sm font-medium text-foreground/80 mb-1.5">
                    Email address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-11 px-3.5 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    suppressHydrationWarning
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !!success}
                  className="w-full h-11 flex items-center justify-center gap-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
                >
                  {loading ? <Spinner /> : success ? "Recovery request submitted" : "Send recovery link"}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setSuccess("");
                      setResetMode("reset");
                    }}
                    className="text-primary hover:text-primary/80 transition-colors font-medium"
                  >
                    Already have a recovery token?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setSuccess("");
                      setResetMode("login");
                    }}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Back to sign in
                  </button>
                </div>
              </form>
            )}

            {/* ── RESET PASSWORD FORM ── */}
            {resetMode === "reset" && (
              <form onSubmit={handleResetPassword} className="space-y-4" suppressHydrationWarning>
                {resetToken && (
                  <div className="rounded-lg border border-border bg-muted/50 p-3 mb-2">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1.5">
                      Recovery token
                    </div>
                    <div className="font-mono text-xs text-primary break-all">{resetToken}</div>
                  </div>
                )}

                <div>
                  <label htmlFor="reset-token" className="block text-sm font-medium text-foreground/80 mb-1.5">
                    Token
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-lg border border-input bg-background text-sm text-foreground font-mono transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    suppressHydrationWarning
                  />
                </div>

                <div>
                  <label htmlFor="new-password" className="block text-sm font-medium text-foreground/80 mb-1.5">
                    New password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                    suppressHydrationWarning
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 flex items-center justify-center gap-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
                >
                  {loading ? <Spinner /> : "Set new password"}
                </button>
              </form>
            )}

            {/* Divider */}
            <div className="flex items-center gap-3 my-6">
              <div className="flex-1 h-px bg-border"></div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Or continue with</span>
              <div className="flex-1 h-px bg-border"></div>
            </div>

            {/* SSO Buttons */}
            <div className="grid grid-cols-2 gap-2 mb-6">
              <button
                type="button"
                onClick={() => handleSSO("Google")}
                className="group flex items-center justify-center gap-2 h-10 rounded-lg border border-input bg-background text-sm font-medium text-foreground/80 transition-all hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <GoogleIcon className="w-4 h-4 text-foreground/60 group-hover:text-foreground transition-colors" />
                Google
              </button>
              <button
                type="button"
                onClick={() => handleSSO("Microsoft")}
                className="group flex items-center justify-center gap-2 h-10 rounded-lg border border-input bg-background text-sm font-medium text-foreground/80 transition-all hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <MicrosoftIcon className="w-4 h-4 text-foreground/60 group-hover:text-foreground transition-colors" />
                Microsoft
              </button>
              <button
                type="button"
                onClick={() => handleSSO("Okta")}
                className="group flex items-center justify-center gap-2 h-10 rounded-lg border border-input bg-background text-sm font-medium text-foreground/80 transition-all hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <OktaIcon className="w-4 h-4 text-foreground/60 group-hover:text-foreground transition-colors" />
                Okta
              </button>
              <button
                type="button"
                onClick={() => handleSSO("SAML")}
                className="group flex items-center justify-center gap-2 h-10 rounded-lg border border-input bg-background text-sm font-medium text-foreground/80 transition-all hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <SAMLIcon className="w-4 h-4 text-foreground/60 group-hover:text-foreground transition-colors" />
                SAML
              </button>
            </div>

            {/* Sign up link */}
            {resetMode === "login" && (
              <p className="text-center text-sm text-muted-foreground">
                New to SecureBox AI?{" "}
                <button
                  onClick={() => router.push("/signup")}
                  className="text-primary hover:text-primary/80 font-semibold transition-colors flex items-center justify-center gap-1 mx-auto"
                >
                  Create account <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </p>
            )}

            {/* Footer */}
            <p className="text-center text-[11px] text-muted-foreground/60 pt-4">
              By signing in, you agree to our{" "}
              <span className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                Terms
              </span>{" "}
              and{" "}
              <span className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                Privacy Policy
              </span>
              .
            </p>
          </div>
        </motion.div>
      </div>
    </div>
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    }>
      <LoginPageInner />
    </Suspense>
  );
}

