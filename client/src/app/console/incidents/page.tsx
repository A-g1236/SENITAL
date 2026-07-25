"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function IncidentsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/console?view=incidents");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-[400px] bg-background">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
