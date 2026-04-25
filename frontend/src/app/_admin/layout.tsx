import React from "react";
import { ModelProvider } from "@/lib/ModelContext";

export default function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <div className="flex h-screen w-full bg-zinc-950 text-zinc-100 overflow-hidden">
        <main className="flex-1 relative flex flex-col min-w-0">
          {children}
        </main>
      </div>
    </ModelProvider>
  );
}
