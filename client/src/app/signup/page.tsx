"use client";

import React, { useState, Suspense } from "react";
import { Shield, ArrowRight, Eye, EyeOff, AlertCircle, CheckCircle, Building2, User, Mail, Lock, Server, FileLock, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { OrgInfo, OrgSignupResponse } from "@/types/org";

// ── SearchParams wrapper to satisfy Next.js 16 CSR bailout rule ──
function SignUpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const { session: authSession, loading: authLoading } = useAuth();

  const [orgName, setOrgName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [inviteDetails, setInviteDetails] = useState<{ email?: string; orgName?: string; role?: string } | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdOrg, setCreatedOrg] = useState<OrgInfo | null>(null);

  // Fetch invitation details if token exists
  React.useEffect(() => {
    if (token) {
      const fetchInvite = async () => {
        try {
          const res = await fetch(`/api/v1/invitations/${token}`);
          if (!res.ok) throw new Error("Invalid or expired invitation token.");
          const data = await res.json();
          setInviteDetails(data);
          setEmail(data.email);
          setOrgName(data.orgName || "Default Organization");
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : "Failed to load invitation");
        }
      };
      fetchInvite();
    }
  }, [token]);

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

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Client-side validation (browser validation disabled via noValidate)
    if ((!token && !orgName?.trim()) || !email?.trim() || !password) {
      setError("Please fill in all required fields.");
      return;
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError("Please enter a valid email address (e.g., user@company.com).");
      return;
    }

    if (orgName.trim().length < 2) {
      setError("Organization name must be at least 2 characters.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      let res;
      if (token) {
        // Complete registration for invitation
        res = await fetch("/api/v1/users/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            displayName: displayName || email.split("@")[0],
            password
          })
        });
      } else {
        // Create new isolated organization
        res = await fetch("/api/v1/orgs/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            org_name: orgName,
            admin_email: email,
            admin_password: password,
            admin_display_name: displayName || `${orgName} Admin`
          })
        });
      }

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.detail || "Sign up failed");
      }

      // For new org creation, capture details for confirmation screen
      if (!token && data.org_id) {
        setCreatedOrg({
          id: data.org_id,
          name: data.org_name,
          adminEmail: data.admin_email
        });
      }

      setSuccess(true);

      // Token flow (invitation): auto-redirect to login after 3s
      // Org flow: user sees explicit confirmation with org ID before proceeding
      if (token) {
        setTimeout(() => {
          router.push("/");
        }, 3000);
      }

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // SUCCESS VIEW — Organization Confirmed
  // ─────────────────────────────────────────────────────────────
  if (success && createdOrg) {
    return (
      <div className="min-h-screen bg-background flex relative overflow-hidden font-sans">
        {/* Subtle Pattern Background */}
        <div className="absolute inset-0 opacity-[0.025] pointer-events-none" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, #212121 1px, transparent 0)` }} />
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/8 rounded-full blur-3xl" />

        {/* LEFT PANEL — Branding */}
        <div className="hidden lg:flex lg:w-[420px] xl:w-[480px] flex-col justify-between relative bg-muted/30 border-r border-border">
          <div className="p-10 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-10">
              <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <span className="text-lg font-semibold tracking-tight text-foreground">SENITAL<span className="text-emerald-600">.ai</span></span>
                <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Provisioning System</div>
              </div>
            </div>

            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight text-foreground leading-tight mb-3">
              Your organization<br />
              <span className="text-emerald-600">is isolated.</span>
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm mb-8">
              SENITAL creates a cryptographically isolated tenant for your company. No data crosses organizational boundaries.
            </p>

            <div className="space-y-3">
              {[
                { label: "Dedicated Database Tenant", icon: <Server className="w-4 h-4" />, desc: "Your org's UUID is used as the tenant ID" },
                { label: "End-to-End Encrypted Vault", icon: <FileLock className="w-4 h-4" />, desc: "API keys encrypted per-organization" },
                { label: "Zero-Trust Isolation", icon: <ShieldCheck className="w-4 h-4" />, desc: "All queries filtered by orgId" },
              ].map((b, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-start gap-2.5 text-sm text-foreground bg-card border border-border shadow-sm p-3 rounded-xl w-fit">
                  <span className="text-emerald-600 mt-0.5">{b.icon}</span>
                  <div>
                    <div className="font-medium">{b.label}</div>
                    <div className="text-xs text-muted-foreground">{b.desc}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="p-8 border-t border-border">
            <p className="text-[11px] text-muted-foreground/70">
              © 2026 SENITAL — Multi-tenant Zero-Trust Architecture.
            </p>
          </div>
        </div>

        {/* RIGHT PANEL — Confirmation */}
        <div className="flex-1 flex items-center justify-center p-6 md:p-10 relative">
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-[480px] relative z-10">
            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
              <div className="relative py-8 px-7 text-center">
                {/* Success Icon */}
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", duration: 0.6 }} className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-5">
                  <ShieldCheck className="w-7 h-7 text-emerald-600" />
                </motion.div>

                <h1 className="text-xl font-semibold text-foreground mb-2">Organization Provisioned</h1>
                <p className="text-sm text-muted-foreground mb-7">
                  Your isolated ShieldAI tenant has been created. Save these details — they&apos;re required for desktop app setup.
                </p>

                {/* Org Details Card */}
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-muted/50 border border-border rounded-xl p-5 mb-5 text-left">
                  <div className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2.5 text-sm">
                    <span className="text-muted-foreground font-medium">Organization</span>
                    <span className="text-foreground font-medium">{createdOrg.name}</span>

                    <span className="text-muted-foreground font-medium">Org ID</span>
                    <span className="text-foreground font-mono text-xs break-all">{createdOrg.id}</span>

                    <span className="text-muted-foreground font-medium">Admin Email</span>
                    <span className="text-foreground">{createdOrg.adminEmail}</span>

                    <span className="text-muted-foreground font-medium">Role</span>
                    <span className="text-amber-600 font-medium">Organization Owner</span>
                  </div>
                </motion.div>

                {/* Isolation Notice */}
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="bg-emerald-50 border border-emerald-100 rounded-lg p-4 mb-6">
                  <div className="flex items-start gap-2.5">
                    <Shield className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <div className="text-left">
                      <div className="text-xs font-medium text-emerald-700 mb-1">Your Data Is Isolated</div>
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        <strong className="text-foreground">This organization exists in its own encrypted tenant.</strong> Other ShieldAI users cannot access your data, incidents, or API keys — even if they use the same platform. Your Org ID (shown above) uniquely identifies your isolated environment.
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Actions */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="space-y-3">
                  <button
                    onClick={() => router.push("/")}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium transition-all shadow-sm border-0 cursor-pointer hover:opacity-85 active:scale-[0.98]"
                  >
                    Continue to Sign In
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <p className="text-xs text-muted-foreground">
                    Use the admin email and password you just set to log in.
                  </p>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // SIGN-UP FORM VIEW
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex relative overflow-hidden font-sans">
      {/* Subtle Pattern Background */}
      <div className="absolute inset-0 opacity-[0.025] pointer-events-none" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, #212121 1px, transparent 0)` }} />

      {/* LEFT PANEL — Branding */}
      <div className="hidden lg:flex lg:w-[420px] xl:w-[480px] flex-col justify-between relative bg-muted/30 border-r border-border">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,0,0,0.03)_1px,transparent_1px)] bg-[size:32px_32px]" />

        <div className="relative z-10 p-10 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm cursor-pointer" onClick={() => router.push("/")}>
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-semibold tracking-tight text-foreground">SENITAL<span className="text-emerald-600">.ai</span></span>
              <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Provisioning System</div>
            </div>
          </div>

          <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight text-foreground leading-tight mb-3">
            Provision your<br />
            <span className="text-emerald-600">Secure AI Gateway.</span>
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-sm mb-8">
            Create a fully isolated tenant organization. Your admin account becomes the <strong className="text-foreground">org_owner</strong> of a cryptographically separate environment.
          </p>

          <div className="space-y-3">
            {[
              { label: "Tenant Isolation via UUID", icon: <Server className="w-4 h-4" /> },
              { label: "Org Owner Privileges", icon: <User className="w-4 h-4" /> },
              { label: "Encrypted Per-Org Vault", icon: <FileLock className="w-4 h-4" /> },
              { label: "Zero-Trust Data Separation", icon: <ShieldCheck className="w-4 h-4" /> },
            ].map((b, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-center gap-2.5 text-sm text-foreground bg-card border border-border shadow-sm p-3 rounded-xl">
                <span className="text-emerald-600">{b.icon}</span>
                {b.label}
              </motion.div>
            ))}
          </div>
        </div>

        <div className="p-8 border-t border-border">
          <p className="text-[11px] text-muted-foreground/70">
            © 2026 SENITAL — Multi-tenant Zero-Trust Security.
          </p>
        </div>
      </div>

      {/* RIGHT PANEL — Sign Up Form */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-10 relative">
        <div className="absolute inset-0 opacity-[0.015]" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, #212121 1px, transparent 0)` }} />

        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-[440px] relative z-10">
          <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="p-7">
              {/* Header */}
              <div className="mb-7">
                <h1 className="text-xl font-semibold text-foreground tracking-tight">
                  {token ? "Join Organization" : "Create Isolated Organization"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {token
                    ? `You've been invited to join ${orgName}.`
                    : "Provision a new tenant. Your company gets its own encrypted, isolated environment."}
                </p>
              </div>

              {success ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle className="w-14 h-14 text-emerald-600 mb-3" />
                  <h2 className="text-lg font-semibold text-foreground mb-2">Registration Complete</h2>
                  <p className="text-sm text-muted-foreground">
                    {token ? "Redirecting to login..." : "Your organization has been successfully created."}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSignUp} noValidate className="space-y-4">
                  {error && (
                    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2 px-3 py-2.5 bg-destructive/10 border border-destructive/20 rounded-lg">
                      <AlertCircle className="w-3.5 h-3.5 text-destructive flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-destructive font-medium">{error}</span>
                    </motion.div>
                  )}

                  {/* Isolation Notice Banner */}
                  {!token && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-emerald-50 border border-emerald-100 rounded-lg p-3 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <div className="text-xs text-muted-foreground">
                        <span className="text-emerald-700 font-medium">Isolated Tenant:</span> This creates a completely separate organization. You will be the <em className="text-foreground">org_owner</em> with full administrative control.
                      </div>
                    </motion.div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">Organization Name</label>
                      <div className="relative">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"><Building2 className="w-3.5 h-3.5" /></div>
                        <input
                          type="text"
                          value={orgName}
                          onChange={e => setOrgName(e.target.value)}
                          placeholder="Acme Corp"
                          disabled={!!token}
                          className="w-full bg-background border border-border rounded-lg pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-ring focus:ring-2 focus:ring-ring/20 transition-all disabled:opacity-50 disabled:bg-muted/50"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">Your Full Name</label>
                      <div className="relative">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"><User className="w-3.5 h-3.5" /></div>
                        <input
                          type="text"
                          value={displayName}
                          onChange={e => setDisplayName(e.target.value)}
                          placeholder="John Doe"
                          className="w-full bg-background border border-border rounded-lg pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-ring focus:ring-2 focus:ring-ring/20 transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">Admin Email</label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"><Mail className="w-3.5 h-3.5" /></div>
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="admin@acme.com"
                        disabled={!!token}
                        className="w-full bg-background border border-border rounded-lg pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-ring focus:ring-2 focus:ring-ring/20 transition-all disabled:opacity-50 disabled:bg-muted/50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">Secure Password</label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"><Lock className="w-3.5 h-3.5" /></div>
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-background border border-border rounded-lg pl-9 pr-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-ring focus:ring-2 focus:ring-ring/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/60 hover:text-muted-foreground transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium transition-all shadow-sm border-0 cursor-pointer hover:opacity-90 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:opacity-50"
                    >
                      {loading && (
                        <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                      )}
                      {token ? "Complete Registration" : "Provision New Organization"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-3 gap-3">
                    <button
                      type="button"
                      onClick={() => router.push("/")}
                      className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Already have an account? <span className="font-medium text-foreground/70">Sign in</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/?forgot=1")}
                      className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                </form>
              )}

              {/* Footer */}
              {!success && (
                <p className="text-center text-[10px] text-muted-foreground/60 mt-7 leading-relaxed">
                  By provisioning, you agree to the <span className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">Enterprise SLA</span> and <span className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">Data Privacy Addendum</span>.
                </p>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

// ── Top-level page component with Suspense boundary ──
export default function SignUpPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center font-sans">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    }>
      <SignUpContent />
    </Suspense>
  );
}
