import type { Metadata } from "next";
import { Sidebar } from "./_components/Sidebar";
import { Topbar } from "./_components/Topbar";

export const metadata: Metadata = {
  title: "Sentinel · Administrative Console",
};

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="tac-theme dark flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--tac-surface)] relative">
        <Topbar />
        <main className="flex-1 overflow-auto p-6 flex flex-col gap-4">
          {children}
        </main>
      </div>
    </div>
  );
}
