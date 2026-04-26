import React from "react";
import { ModelProvider } from "@/lib/ModelContext";

export default function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <div className="h-screen w-full bg-background text-foreground overflow-hidden">
        {children}
      </div>
    </ModelProvider>
  );
}
