import { SecureSidebar } from "@/components/secure/Sidebar";
import { ModelProvider } from "@/lib/ModelContext";
import { ChatProvider } from "@/lib/ChatContext";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <ChatProvider>
        <div className="flex h-screen w-full overflow-hidden">
          <SecureSidebar />
          <main className="flex-1 flex flex-col min-w-0">
            {children}
          </main>
        </div>
      </ChatProvider>
    </ModelProvider>
  );
}
