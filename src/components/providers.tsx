"use client";

import { useEffect, type ReactNode } from "react";
import { useExperience, useThemeAndContrast } from "@/lib/motion";

export function Providers({ children }: { children: ReactNode }) {
  useExperience();
  useThemeAndContrast();

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return <>{children}</>;
}
