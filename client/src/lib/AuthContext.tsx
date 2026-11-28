"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { secureFetch } from "./api";
import { TenantPrompt } from "@/components/setup/TenantPrompt";
// Safe dynamic Tauri invoke check
const safeTauriInvoke = async (cmd: string, args?: Record<string, unknown>) => {
  if (typeof window !== 'undefined' && (window as Window & { __TAURI__?: unknown }).__TAURI__) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke(cmd, args);
    } catch (e) {
      console.warn("Tauri invoke failed:", e);
    }
  }
};

export interface AuthSession {
  email: string;
  role: string;
  orgId: string;
  orgName: string;
}

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  isAdmin: boolean;
  isEmployee: boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Routes that don't require auth
const PUBLIC_ROUTES = ["/", "/signup"];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsInit, setNeedsInit] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Desktop initialization check.
    // NOTE: localStorage here only stores the *tenant slug* used to bootstrap the
    // Tauri sidecar (which sqlite DB to mount). It is NOT auth state — the
    // authoritative session lives in the HttpOnly `access_token` cookie set by
    // /api/login and validated server-side via RS256 JWT.
    if ((window as Window & { __TAURI__?: unknown }).__TAURI__) {
      const savedOrgId = localStorage.getItem("shield_org_id");
      if (!savedOrgId) {
        const id = requestAnimationFrame(() => {
          setNeedsInit(true);
          setLoading(false);
        });
        return () => cancelAnimationFrame(id);
      } else {
        // Auto-init sidecar if it's not already running
        safeTauriInvoke("init_tenant", { org_id: savedOrgId });
      }
    }
    
    // Skip auth check on public routes
    if (PUBLIC_ROUTES.includes(pathname)) {
      const id = requestAnimationFrame(() => setLoading(false));
      return () => cancelAnimationFrame(id);
    }

    secureFetch<{ email: string; role: string; orgId?: string; orgName?: string }>("/api/verify")
      .then((data) => {
        setSession({
          email: data.email,
          role: data.role,
          orgId: data.orgId || "default",
          orgName: data.orgName || "Organization",
        });

        // Role-based route protection
        const role = data.role?.toLowerCase();
        if (pathname.startsWith("/admin") && role === "employee") {
          router.push("/chat");
        }
      })
      .catch(() => {
        setSession(null);
        if (!PUBLIC_ROUTES.includes(pathname)) {
          router.push("/");
        }
      })
      .finally(() => setLoading(false));
  }, [pathname, router]);

  const isAdmin =
    session?.role === "org_owner" ||
    session?.role === "admin" ||
    session?.role === "manager";
  const isEmployee = session?.role === "employee";

  const logout = useCallback(async () => {
    // Server-side cookie revocation first (HttpOnly cookies cannot be cleared from JS)
    try {
      await secureFetch("/api/logout", { method: "POST" });
    } catch (e) {
      // Network failure shouldn't block local logout
      console.warn("Server logout failed; clearing local session anyway", e);
    }
    // Belt-and-suspenders local clear
    document.cookie = "access_token=; path=/; max-age=0";
    setSession(null);
    router.push("/");
  }, [router]);

  if (needsInit) {
    return <TenantPrompt onComplete={() => setNeedsInit(false)} />;
  }

  return (
    <AuthContext.Provider value={{ session, loading, isAdmin, isEmployee, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
