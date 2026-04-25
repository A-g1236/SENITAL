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

  const [inviteDetails, setInviteDetails] = useState<any>(null);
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
          setOrgName(data.orgName);
        } catch (err: any) {
          setError(err.message);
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

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // SUCCESS VIEW — Organization Confirmed
  // ─────────────────────────────────────────────────────────────
  if (success && createdOrg) {
    return (
      <div className="min-h-screen bg-zinc-950 flex relative overflow-hidden font-sans">
        {/* Background Effects */}
        <motion.div animate={{ y: ["0%", "100%", "0%"] }} transition={{ duration: 15, repeat: Infinity, ease: "linear" }} className="absolute inset-0 z-0 opacity-[0.03] pointer-events-none" style={{ background: "linear-gradient(to bottom, transparent, #10b981, transparent)", height: "20%" }} />

        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-emerald-500/[0.03] rounded-full blur-[100px]" />
        <div className="absolute top-1/2 right-0 w-[300px] h-[300px] bg-emerald-500/[0.02] rounded-full blur-[80px]" />

        {/* LEFT PANEL — Branding */}
        <div className="hidden lg:flex lg:w-[480px] xl:w-[540px] flex-col justify-between relative bg-zinc-900/30 border-r border-zinc-800/50">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.15)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.15)_1px,transparent_1px)] bg-[size:48px_48px]" />
          <div className="relative z-10 p-10 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-12">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.3)]">
                <Shield className="w-6 h-6 text-zinc-950" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-zinc-100">SHIELD<span className="text-emerald-500">.ai</span></span>
                <div className="text-[10px] text-zinc-600 font-bold uppercase tracking-[0.15em]">Provisioning System</div>
              </div>
            </div>

            <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-zinc-100 leading-tight mb-4">
              Your organization<br />
              <span className="text-emerald-400">is isolated.</span>
            </h2>
            <p className="text-[14px] text-zinc-500 leading-relaxed max-w-sm mb-10">
              ShieldAI creates a cryptographically isolated tenant for your company.
              No data crosses organizational boundaries.
            </p>

            <div className="space-y-4">
              {[
                { label: "Dedicated Database Tenant", icon: <Server className="w-4 h-4" />, desc: "Your org's UUID is used as the tenant ID" },
                { label: "End-to-End Encrypted Vault", icon: <FileLock className="w-4 h-4" />, desc: "API keys encrypted per-organization" },
                { label: "Zero-Trust Isolation", icon: <ShieldCheck className="w-4 h-4" />, desc: "All queries filtered by orgId" },
              ].map((b, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-start gap-3 text-[13px] text-zinc-300 bg-white/5 border border-white/10 p-3 rounded-xl w-fit">
                  <span className="text-emerald-500 mt-0.5">{b.icon}</span>
                  <div>
                    <div className="font-semibold">{b.label}</div>
                    <div className="text-[11px] text-zinc-500">{b.desc}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="relative z-10 p-10 border-t border-zinc-800/50">
            <p className="text-[10px] text-zinc-700">
              © 2026 Shield.ai — Multi-tenant Zero-Trust Architecture.
            </p>
          </div>
        </div>

        {/* RIGHT PANEL — Confirmation */}
        <div className="flex-1 flex items-center justify-center p-6 md:p-12 relative">
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-[520px] relative z-20">
            <div className="absolute inset-0 bg-zinc-900/40 backdrop-blur-2xl border border-zinc-800/50 rounded-2xl -m-8 -z-10 shadow-[0_0_50px_rgba(0,0,0,0.5)]" />

            <div className="relative py-8 px-8 text-center">
              {/* Success Icon */}
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", duration: 0.6 }} className="w-20 h-20 bg-emerald-500/20 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
                <ShieldCheck className="w-10 h-10 text-emerald-500" />
              </motion.div>

              <h1 className="text-2xl font-bold text-zinc-100 mb-2">Organization Provisioned</h1>
              <p className="text-[13px] text-zinc-500 mb-8">
                Your isolated ShieldAI tenant has been created. Save these details — they're required for desktop app setup.
              </p>

              {/* Org Details Card */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-zinc-950 border border-zinc-800 rounded-xl p-6 mb-6 text-left">
                <div className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-3 text-sm">
                  <span className="text-zinc-500 font-semibold">Organization</span>
                  <span className="text-zinc-200 font-mono">{createdOrg.name}</span>

                  <span className="text-zinc-500 font-semibold">Org ID</span>
                  <span className="text-zinc-200 font-mono text-xs break-all">{createdOrg.id}</span>

                  <span className="text-zinc-500 font-semibold">Admin Email</span>
                  <span className="text-zinc-200">{createdOrg.adminEmail}</span>

                  <span className="text-zinc-500 font-semibold">Role</span>
                  <span className="text-amber-400 font-bold">Organization Owner</span>
                </div>
              </motion.div>

              {/* Isolation Notice */}
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 mb-8">
                <div className="flex items-start gap-3">
                  <Shield className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                  <div className="text-left">
                    <div className="text-[12px] font-bold text-emerald-400 mb-1">Your Data Is Isolated</div>
                    <div className="text-[11px] text-zinc-400 leading-relaxed">
                      <strong className="text-zinc-300">This organization exists in its own encrypted tenant.</strong> Other ShieldAI users cannot access your data, incidents, or API keys — even if they use the same platform. Your Org ID (shown above) uniquely identifies your isolated environment.
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Actions */}
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="space-y-3">
                <button onClick={() => router.push("/login")} className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-emerald-500 text-zinc-950 rounded-lg text-[14px] font-bold hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.15)]">
                  Continue to Sign In
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-[11px] text-zinc-600">
                  Use the admin email and password you just set to log in.
                </p>
              </motion.div>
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
    <div className="min-h-screen bg-zinc-950 flex relative overflow-hidden font-sans">
      <motion.div animate={{ y: ["0%", "100%", "0%"] }} transition={{ duration: 15, repeat: Infinity, ease: "linear" }} className="absolute inset-0 z-0 opacity-[0.03] pointer-events-none" style={{ background: "linear-gradient(to bottom, transparent, #10b981, transparent)", height: "20%" }} />

      {/* LEFT PANEL — Branding */}
      <div className="hidden lg:flex lg:w-[480px] xl:w-[540px] flex-col justify-between relative bg-zinc-900/30 border-r border-zinc-800/50">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.15)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.15)_1px,transparent_1px)] bg-[size:48px_48px]" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-emerald-500/[0.03] rounded-full blur-[100px]" />

        <div className="relative z-10 p-10 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.3)] cursor-pointer" onClick={() => router.push("/")}>
              <Shield className="w-6 h-6 text-zinc-950" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-zinc-100">SHIELD<span className="text-emerald-500">.ai</span></span>
              <div className="text-[10px] text-zinc-600 font-bold uppercase tracking-[0.15em]">Provisioning System</div>
            </div>
          </div>

          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-zinc-100 leading-tight mb-4">
            Provision your<br />
            <span className="text-emerald-400">Secure AI Gateway.</span>
          </h2>
          <p className="text-[14px] text-zinc-500 leading-relaxed max-w-sm mb-10">
            Create a fully isolated tenant organization. Your admin account becomes the <strong className="text-zinc-300">org_owner</strong> of a cryptographically separate environment.
          </p>

          <div className="space-y-4">
            {[
              { label: "Tenant Isolation via UUID", icon: <Server className="w-4 h-4" /> },
              { label: "Org Owner Privileges", icon: <User className="w-4 h-4" /> },
              { label: "Encrypted Per-Org Vault", icon: <FileLock className="w-4 h-4" /> },
              { label: "Zero-Trust Data Separation", icon: <ShieldCheck className="w-4 h-4" /> },
            ].map((b, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-center gap-3 text-[13px] text-zinc-300 bg-white/5 border border-white/10 p-3 rounded-xl w-fit">
                <span className="text-emerald-500">{b.icon}</span>
                {b.label}
              </motion.div>
            ))}
          </div>
        </div>

        <div className="relative z-10 p-10 border-t border-zinc-800/50">
          <p className="text-[10px] text-zinc-700">
            © 2026 Shield.ai — Multi-tenant Zero-Trust Security.
          </p>
        </div>
      </div>

      {/* RIGHT PANEL — Sign Up Form */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 relative">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(39,39,42,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(39,39,42,0.08)_1px,transparent_1px)] bg-[size:32px_32px]" />

        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-[480px] relative z-20">
          <div className="absolute inset-0 bg-zinc-900/40 backdrop-blur-2xl border border-zinc-800/50 rounded-2xl -m-8 -z-10 shadow-[0_0_50px_rgba(0,0,0,0.5)]" />

          <div className="relative">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-zinc-100 tracking-tight">
                {token ? "Join Organization" : "Create Isolated Organization"}
              </h1>
              <p className="text-[13px] text-zinc-500 mt-1">
                {token
                  ? `You've been invited to join ${orgName}.`
                  : "Provision a new tenant. Your company gets its own encrypted, isolated environment."}
              </p>
            </div>

            {success ? (
              ...
            ) : (
              <form onSubmit={handleSignUp} noValidate className="space-y-4">
                {error && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 px-3 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                    <span className="text-[11px] text-rose-400 font-semibold">{error}</span>
                  </motion.div>
                )}

                {/* Isolation Notice Banner */}
                {!token && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 flex items-start gap-3">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <div className="text-[11px] text-zinc-400">
                      <strong className="text-emerald-400">Isolated Tenant:</strong> This creates a completely separate organization. You will be the <em className="text-zinc-300">org_owner</em> with full administrative control.
                    </div>
                  </motion.div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5 uppercase tracking-wider">Organization Name</label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600"><Building2 className="w-3.5 h-3.5" /></div>
                      <input type="text" value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Acme Corp" disabled={!!token} className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all disabled:opacity-50" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5 uppercase tracking-wider">Your Full Name</label>
                    <div className="relative">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600"><User className="w-3.5 h-3.5" /></div>
                      <input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="John Doe" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5 uppercase tracking-wider">Admin Email</label>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600"><Mail className="w-3.5 h-3.5" /></div>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@acme.com" disabled={!!token} className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3.5 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all disabled:opacity-50" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1.5 uppercase tracking-wider">Secure Password</label>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600"><Lock className="w-3.5 h-3.5" /></div>
                    <input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-10 py-2.5 text-[13px] text-zinc-200 placeholder-zinc-700 outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-700 transition-all" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                  </div>
                </div>

                <div className="pt-2">
                  <button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-500 text-zinc-950 rounded-lg text-[14px] font-bold hover:bg-emerald-400 transition-all shadow-[0_0_20px_rgba(16,185,129,0.15)] disabled:opacity-50">
                    {loading ? <Spinner dark /> : token ? "Complete Registration" : "Provision New Organization"}
                  </button>
                </div>

                <div className="flex items-center justify-center pt-4">
                  <button type="button" onClick={() => router.push("/")} className="text-[12px] text-zinc-500 hover:text-zinc-300 transition-colors flex items-center gap-1.5">
                    Already have an account? <span className="font-bold text-zinc-400">Sign in</span>
                  </button>
                </div>
              </form>
            )}

            {/* Footer */}
            {!success && (
              <p className="text-center text-[10px] text-zinc-800 mt-8">
                By provisioning, you agree to the <span className="text-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors">Enterprise SLA</span> and <span className="text-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors">Data Privacy Addendum</span>.
              </p>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Spinner({ dark }: { dark?: boolean }) {
  return <div className={`w-4 h-4 border-2 rounded-full animate-spin ${dark ? "border-zinc-950/30 border-t-zinc-950" : "border-zinc-600/30 border-t-zinc-400"}`} />;
}

// ── Top-level page component with Suspense boundary ──
export default function SignUpPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center font-sans">
        <div className="w-10 h-10 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    }>
      <SignUpContent />
    </Suspense>
  );
}
