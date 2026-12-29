"use client";

import { useEffect, type ReactNode } from "react";
import { useThemeAndContrast } from "@/lib/motion";

export function Providers({ children }: { children: ReactNode }) {
useThemeAndContrast();

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return <>{children}</>;
}
