import React from "react";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="h-screen w-full bg-slate-50 text-slate-900 overflow-hidden">{children}</div>;
}
