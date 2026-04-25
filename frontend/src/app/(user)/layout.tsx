import { SecureSidebar } from "@/components/secure/Sidebar";
import { ModelProvider } from "@/lib/ModelContext";

export default function UserLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <div className="flex h-screen w-full overflow-hidden">
        <SecureSidebar />
        <main className="flex-1 flex flex-col min-w-0">
          {children}
        </main>
      </div>
    </ModelProvider>
  );
}
