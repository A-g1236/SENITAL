"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { Shield } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { session, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    router.replace(session ? "/admin" : "/login");
  }, [session, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <Shield className="w-8 h-8 text-slate-300 animate-pulse" />
        <div className="text-xs uppercase tracking-widest text-slate-400">Loading Sentinel…</div>
      </div>
    </div>
  );
}
