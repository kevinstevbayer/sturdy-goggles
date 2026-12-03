"use client";

import { useCallback, useEffect, useState } from "react";

export type ExperienceMode = "basic" | "animated";
export type ThemePreference = "auto" | "light" | "dark";
export type ContrastMode = "normal" | "high";

const EXP_KEY = "experience";
const LOW_END_OVERRIDE_KEY = "th2027_low_end_override";
const THEME_KEY = "th2027_theme";
const CONTRAST_KEY = "th2027_contrast";

export const MOTION_TOKENS = {
  durFastMs: 120,
  durBaseMs: 220,
  durSlowMs: 400,
  easeStandard: [0.2, 0, 0, 1] as const,
  springNumber: { stiffness: 300, damping: 28 },
  staggerMs: 30,
  maxStaggerItems: 8
};

/**
 * Pure SVG timer ring progress [0..1] for Host stopwatch & Floater tiles.
 */
export function ringProgress(elapsedMs: number, capMs: number): number {
  if (capMs <= 0) return 1;
  if (elapsedMs <= 0) return 0;
  return Math.min(1, Math.max(0, elapsedMs / capMs));
}

/**
 * Pure low-end frame-time detector:
 * Auto-triggers when p95 frame time exceeds 24ms over at least 120 sampled frames.
 */
export function detectLowEndFromFrames(frameTimesMs: number[]): boolean {
  if (frameTimesMs.length < 120) return false;
  const sorted = [...frameTimesMs].sort((a, b) => a - b);
  const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return (sorted[p95Index] ?? 0) > 24;
}

/**
 * Computes rank delta for leaderboard rows (+n = moved up, -n = moved down).
 */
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

export function useLowEnd(): {
  lowEnd: boolean;
  override: "auto" | "on" | "off";
  setOverride: (next: "auto" | "on" | "off") => void;
} {
  const [override, setOverrideState] = useState<"auto" | "on" | "off">("auto");
  const [autoDetected, setAutoDetected] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(LOW_END_OVERRIDE_KEY);
    if (saved === "on" || saved === "off" || saved === "auto") {
      setOverrideState(saved);
    }

    // Sample 120 animation frames once while visible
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

  const setOverride = useCallback((next: "auto" | "on" | "off") => {
    setOverrideState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LOW_END_OVERRIDE_KEY, next);
    }
  }, []);

  const lowEnd = override === "on" ? true : override === "off" ? false : autoDetected;
  return { lowEnd, override, setOverride };
}

export function useExperience(): {
  experience: ExperienceMode;
  setExperience: (mode: ExperienceMode) => void;
  reducedMotion: boolean;
  lowEnd: boolean;
} {
  const reducedMotion = useReducedMotion();
  const { lowEnd } = useLowEnd();
  const [stored, setStored] = useState<ExperienceMode | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(EXP_KEY);
    if (saved === "basic" || saved === "animated") {
      setStored(saved);
    }
    const onCustom = (e: Event) => {
      const val = (e as CustomEvent<ExperienceMode>).detail;
      if (val === "basic" || val === "animated") setStored(val);
    };
    window.addEventListener("th2027-experience-change", onCustom);
    return () => window.removeEventListener("th2027-experience-change", onCustom);
  }, []);

  const effective: ExperienceMode = reducedMotion
    ? "basic"
    : stored ?? (lowEnd ? "basic" : "animated");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.experience = effective;
    }
  }, [effective]);

  const setExperience = useCallback(
    (mode: ExperienceMode) => {
      if (reducedMotion && mode === "animated") return;
      setStored(mode);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(EXP_KEY, mode);
        document.documentElement.dataset.experience = mode;
        window.dispatchEvent(new CustomEvent("th2027-experience-change", { detail: mode }));
      }
    },
    [reducedMotion]
  );

  return { experience: effective, setExperience, reducedMotion, lowEnd };
}

export function useThemeAndContrast(): {
  theme: ThemePreference;
  contrast: ContrastMode;
  setTheme: (next: ThemePreference) => void;
  setContrast: (next: ContrastMode) => void;
} {
  const [theme, setThemeState] = useState<ThemePreference>("auto");
  const [contrast, setContrastState] = useState<ContrastMode>("normal");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const savedContrast = window.localStorage.getItem(CONTRAST_KEY);
    const tVal: ThemePreference =
      savedTheme === "light" || savedTheme === "dark" || savedTheme === "auto" ? savedTheme : "auto";
    const cVal: ContrastMode = savedContrast === "high" ? "high" : "normal";
    setThemeState(tVal);
    setContrastState(cVal);
    document.documentElement.dataset.theme = tVal;
    document.documentElement.dataset.contrast = cVal;
  }, []);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_KEY, next);
      document.documentElement.dataset.theme = next;
    }
  }, []);

  const setContrast = useCallback((next: ContrastMode) => {
    setContrastState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONTRAST_KEY, next);
      document.documentElement.dataset.contrast = next;
    }
  }, []);

  return { theme, contrast, setTheme, setContrast };
}
