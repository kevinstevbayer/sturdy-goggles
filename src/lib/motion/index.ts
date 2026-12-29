"use client";

import { useCallback, useEffect, useState } from "react";

export type ResolvedTheme = "light" | "dark";
export type ContrastMode = "normal" | "high";

const THEME_KEY = "th2027_theme";
const CONTRAST_KEY = "th2027_contrast";
const LEGACY_EXP_KEY = "experience";
const LEGACY_LOW_END_KEY = "th2027_low_end_override";

export const MOTION_TOKENS = {
  durFastMs: 140,
  durPageMs: 200,
  durBaseMs: 220,
  durSlowMs: 400,
  easeStandard: [0.2, 0, 0, 1] as const,
  springSheet: { type: "spring" as const, stiffness: 220, damping: 24 },
  springNav: { type: "spring" as const, stiffness: 220, damping: 24 },
  springNumber: { stiffness: 300, damping: 28 },
  staggerMs: 30,
  maxStaggerItems: 8
};

export function ringProgress(elapsedMs: number, capMs: number): number {
  if (capMs <= 0) return 1;
  if (elapsedMs <= 0) return 0;
  return Math.min(1, Math.max(0, elapsedMs / capMs));
}

export function detectLowEndFromFrames(frameTimesMs: number[]): boolean {
  if (frameTimesMs.length < 120) return false;
  const sorted = [...frameTimesMs].sort((a, b) => a - b);
  const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return (sorted[p95Index] ?? 0) > 24;
}

export function computeRankDelta(prevRank: number | undefined, nextRank: number): number {
  if (prevRank === undefined) return 0;
  return prevRank - nextRank;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Automatic low-end frame detector — used strictly to pause the WebGL silk shader
 * on low-end devices (Section 9), never to swap UI modes.
 */
export function useLowEnd(): { lowEnd: boolean } {
  const [autoDetected, setAutoDetected] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Clean up legacy Basic/Animated keys (Rule 3)
    try {
      window.localStorage.removeItem(LEGACY_EXP_KEY);
      window.localStorage.removeItem(LEGACY_LOW_END_KEY);
      delete document.documentElement.dataset.experience;
    } catch {
      // ignore
    }

    const nav = navigator as Navigator & { deviceMemory?: number };
    if (
      (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) ||
      (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2)
    ) {
      setAutoDetected(true);
      return;
    }

    let rafId = 0;
    let lastTs: number | null = null;
    const samples: number[] = [];

    const step = (ts: number) => {
      if (document.visibilityState === "visible") {
        if (lastTs !== null) {
          const dt = ts - lastTs;
          if (dt > 0 && dt < 250) samples.push(dt);
        }
        lastTs = ts;
      } else {
        lastTs = null;
      }

      if (samples.length >= 120) {
        if (detectLowEndFromFrames(samples)) {
          setAutoDetected(true);
        }
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return { lowEnd: autoDetected };
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readInitialTheme(): ResolvedTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.dataset.theme;
    if (attr === "light" || attr === "dark") return attr;
  }
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  }
  return getSystemTheme();
}

function readInitialContrast(): ContrastMode {
  if (typeof document !== "undefined") {
    if (document.documentElement.dataset.contrast === "high") return "high";
  }
  if (typeof window !== "undefined") {
    if (window.localStorage.getItem(CONTRAST_KEY) === "high") return "high";
  }
  return "normal";
}

/**
 * Liquid Glass Eclipse theme & Sunlight contrast hook.
 * - With no saved choice, follows the OS system theme automatically.
 * - Toggling saves an explicit "light" | "dark" preference and broadcasts across components.
 * - Sunlight mode ("high") is independent and disables glass, blur, and WebGL shader.
 */
export function useThemeAndContrast(): {
  theme: ResolvedTheme;
  contrast: ContrastMode;
  setTheme: (next: ResolvedTheme) => void;
  toggleTheme: () => void;
  setContrast: (next: ContrastMode) => void;
  toggleSunlight: () => void;
} {
  const [theme, setThemeState] = useState<ResolvedTheme>(() => readInitialTheme());
  const [contrast, setContrastState] = useState<ContrastMode>(() => readInitialContrast());

  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncFromStorage = () => {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      const resolved: ResolvedTheme =
        savedTheme === "light" || savedTheme === "dark" ? savedTheme : getSystemTheme();
      const savedContrast = window.localStorage.getItem(CONTRAST_KEY);
      const cVal: ContrastMode = savedContrast === "high" ? "high" : "normal";

      setThemeState(resolved);
      setContrastState(cVal);
      document.documentElement.dataset.theme = resolved;
      document.documentElement.dataset.contrast = cVal;
    };

    syncFromStorage();

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved !== "light" && saved !== "dark") {
        const sys = getSystemTheme();
        setThemeState(sys);
        document.documentElement.dataset.theme = sys;
      }
    };

    const onThemeEvent = (e: Event) => {
      const detail = (e as CustomEvent<ResolvedTheme>).detail;
      if (detail === "light" || detail === "dark") {
        setThemeState(detail);
      }
    };

    const onContrastEvent = (e: Event) => {
      const detail = (e as CustomEvent<ContrastMode>).detail;
      if (detail === "normal" || detail === "high") {
        setContrastState(detail);
      }
    };

    mq.addEventListener("change", onSystemChange);
    window.addEventListener("th2027-theme-change", onThemeEvent);
    window.addEventListener("th2027-contrast-change", onContrastEvent);
    window.addEventListener("storage", syncFromStorage);

    return () => {
      mq.removeEventListener("change", onSystemChange);
      window.removeEventListener("th2027-theme-change", onThemeEvent);
      window.removeEventListener("th2027-contrast-change", onContrastEvent);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  const setTheme = useCallback((next: ResolvedTheme) => {
    setThemeState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_KEY, next);
      document.documentElement.dataset.theme = next;
      window.dispatchEvent(new CustomEvent("th2027-theme-change", { detail: next }));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ResolvedTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
  }, [theme, setTheme]);

  const setContrast = useCallback((next: ContrastMode) => {
    setContrastState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONTRAST_KEY, next);
      document.documentElement.dataset.contrast = next;
      window.dispatchEvent(new CustomEvent("th2027-contrast-change", { detail: next }));
    }
  }, []);

  const toggleSunlight = useCallback(() => {
    setContrast(contrast === "high" ? "normal" : "high");
  }, [contrast, setContrast]);

  return { theme, contrast, setTheme, toggleTheme, setContrast, toggleSunlight };
}
