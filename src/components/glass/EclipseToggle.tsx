"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useMotionValue } from "motion/react";
import { useReducedMotion, useThemeAndContrast } from "@/lib/motion";

/** Configurable hold duration at total eclipse (Section 4). */
export const ECLIPSE_HOLD_MS = 1000;
const PHASE_1_MS = 700; // 0.0 -> 0.7s: knob springs to middle, "Light" fades out
const PHASE_2_MS = 400; // 0.7 -> 1.1s: sun rays retract, moon enters from lower-left -> total eclipse
const PHASE_4_MS = 900; // 2.1 -> 3.0s: corona -> white crescent, knob springs right, "Dark" fades in
export const ECLIPSE_TOTAL_MS = PHASE_1_MS + PHASE_2_MS + ECLIPSE_HOLD_MS + PHASE_4_MS; // 3000ms

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(x: number): number {
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export interface EclipseToggleProps {
  /** 1 = full size (sign-in), 0.5 = compact (More menu, min 48px hit area). */
  scale?: number;
  className?: string;
}

export function EclipseToggle({ scale = 0.35, className = "" }: EclipseToggleProps) {
  const { theme, contrast, setTheme } = useThemeAndContrast();
  const reducedMotion = useReducedMotion();
  const uid = useId().replace(/:/g, "");

  const isDark = theme === "dark";
  const isSunlight = contrast === "high";

  // Motion value progress p in [0, 1]: 0 = Light, 0.37..0.70 = Total Eclipse hold, 1 = Dark
  const progressMv = useMotionValue(isDark ? 1 : 0);
  const [p, setP] = useState<number>(isDark ? 1 : 0);

  const animRef = useRef<{
    rafId: number;
    from: number;
    to: number;
    current: number;
    lastMs: number;
  } | null>(null);

  // Sync progress if theme changed externally (e.g., another toggle or system change)
  useEffect(() => {
    const target = isDark ? 1 : 0;
    if (animRef.current && animRef.current.to === target) return;
    if (animRef.current) {
      window.cancelAnimationFrame(animRef.current.rafId);
      animRef.current = null;
    }
    progressMv.set(target);
    setP(target);
  }, [isDark, progressMv]);

  useEffect(() => {
    return () => {
      if (animRef.current) {
        window.cancelAnimationFrame(animRef.current.rafId);
      }
    };
  }, []);

  function handleToggle() {
    const nextDark = !isDark;
    const target = nextDark ? 1 : 0;

    // Never block input: immediately trigger app theme transition (CSS 1.1s darkening)
    setTheme(nextDark ? "dark" : "light");

    if (reducedMotion || isSunlight) {
      if (animRef.current) {
        window.cancelAnimationFrame(animRef.current.rafId);
        animRef.current = null;
      }
      progressMv.set(target);
      setP(target);
      return;
    }

    // Mid-animation reversal seamlessly starts from current frame
    const currentVal = progressMv.get();
    if (animRef.current) {
      window.cancelAnimationFrame(animRef.current.rafId);
    }

    const state = {
      rafId: 0,
      from: currentVal,
      to: target,
      current: currentVal,
      lastMs: performance.now()
    };
    animRef.current = state;

    const step = (now: number) => {
      const dtMs = Math.min(50, now - state.lastMs);
      state.lastMs = now;
      const dir = state.to > state.from ? 1 : -1;
      const next = clamp01(state.current + (dir * dtMs) / ECLIPSE_TOTAL_MS);
      state.current = next;
      progressMv.set(next);
      setP(next);

      if ((dir === 1 && next < state.to) || (dir === -1 && next > state.to)) {
        state.rafId = window.requestAnimationFrame(step);
      } else {
        animRef.current = null;
      }
    };

    state.rafId = window.requestAnimationFrame(step);
  }

  // Normalized phase breakpoints across ECLIPSE_TOTAL_MS (3000ms default)
  const t1 = PHASE_1_MS / ECLIPSE_TOTAL_MS; // ~0.233 (0.7s)
  const t2 = (PHASE_1_MS + PHASE_2_MS) / ECLIPSE_TOTAL_MS; // ~0.367 (1.1s)
  const t3 = (PHASE_1_MS + PHASE_2_MS + ECLIPSE_HOLD_MS) / ECLIPSE_TOTAL_MS; // ~0.700 (2.1s)

  // Knob center X from track left: Light=44, Middle=117, Dark=190
  let knobX = 44;
  if (p <= t1) {
    knobX = 44 + (117 - 44) * easeOutBack(clamp01(p / t1));
  } else if (p <= t3) {
    knobX = 117;
  } else {
    knobX = 117 + (190 - 117) * easeOutBack(clamp01((p - t3) / (1 - t3)));
  }

  // Label opacities
  const lightLabelOpacity = clamp01(1 - p / (t1 * 0.85));
  const darkLabelOpacity = clamp01((p - t3) / ((1 - t3) * 0.85));

  // Track blend (0..1.1s -> 0..t2)
  const trackDarkMix = easeInOutCubic(clamp01(p / t2));

  // Sun rays retract between 0.6s (0.20) and 1.1s (t2)
  const rayPhase = clamp01((p - 0.18) / (t2 - 0.18));
  const rayScale = 1 - easeInOutCubic(rayPhase);

  // Eclipse intensity: peaks during 1.1s..2.1s (t2..t3)
  const eclipseEnter = easeInOutCubic(clamp01((p - 0.20) / (t2 - 0.20)));
  const eclipseExit = easeInOutCubic(clamp01((p - t3) / (1 - t3)));
  const eclipseHold = clamp01(eclipseEnter * (1 - eclipseExit));

  // Moon mask circle center inside the 40x40 icon space (center = 20, 20):
  // - At p=0 (Sun): parked off lower-left (-14, 54)
  // - At p=t2..t3 (Total Eclipse): centered on sun disc (20, 20)
  // - At p=1 (Crescent Moon): shifted upper-right (27.5, 14.5) carving crisp white crescent
  let maskCx = -14;
  let maskCy = 54;
  if (p <= t2) {
    maskCx = -14 + (20 - -14) * eclipseEnter;
    maskCy = 54 + (20 - 54) * eclipseEnter;
  } else if (p <= t3) {
    maskCx = 20;
    maskCy = 20;
  } else {
    maskCx = 20 + (27.5 - 20) * eclipseExit;
    maskCy = 20 + (14.5 - 20) * eclipseExit;
  }

  // Track color interpolation (#ACAAB0 -> #111013)
  const trackR = Math.round(172 + (17 - 172) * trackDarkMix);
  const trackG = Math.round(170 + (16 - 170) * trackDarkMix);
  const trackB = Math.round(176 + (19 - 176) * trackDarkMix);
  const trackFill = isSunlight
    ? isDark
      ? "#000000"
      : "#FFFFFF"
    : "rgb(" + trackR + "," + trackG + "," + trackB + ")";

  const outerWidth = Math.round(278 * scale);
  const outerHeight = Math.max(48, Math.round(160 * scale));

  // 8 sun rays around (20, 20)
  const rayAngles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={handleToggle}
      className={
        "relative shrink-0 inline-flex items-center justify-center select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-4 rounded-full active:scale-[0.98] transition-transform " +
        className
      }
      style={{
        width: outerWidth + "px",
        height: outerHeight + "px",
        minHeight: "48px",
        minWidth: "48px",
        overflow: "hidden"
      }}
    >
      {/* Scaled 278 x 160 stage: track (234x87) centered at x=22..256, y=36.5..123.5 */}
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: "278px",
          height: "160px",
          transform: "translate(-50%, -50%) scale(" + scale + ")",
          transformOrigin: "center center"
        }}
      >
        {/* TRACK: 234 x 87 pill */}
        <div
          className="absolute rounded-full flex items-center justify-between"
          style={{
            left: "22px",
            top: "36.5px",
            width: "234px",
            height: "87px",
            backgroundColor: trackFill,
            border: isSunlight
              ? "2px solid var(--rim)"
              : "1.5px solid " +
                (trackDarkMix < 0.5
                  ? "rgba(255, 255, 255, 0.85)"
                  : "rgba(255, 255, 255, 0.10)"),
            boxShadow: isSunlight
              ? "none"
              : trackDarkMix < 0.5
                ? "0 0 24px rgba(255, 255, 255, 0.55), inset 0 2px 6px rgba(0, 0, 0, 0.12)"
                : "0 10px 28px rgba(0, 0, 0, 0.65), inset 0 1px 4px rgba(255, 255, 255, 0.06)"
          }}
        >
          {/* "Dark" label on the LEFT */}
          <span
            style={{
              marginLeft: "30px",
              fontSize: "33px",
              fontWeight: 500,
              letterSpacing: "-0.02em",
              color: isSunlight ? "var(--text)" : "#8C8684",
              opacity: darkLabelOpacity,
              pointerEvents: "none"
            }}
          >
            Dark
          </span>

          {/* "Light" label on the RIGHT */}
          <span
            style={{
              marginRight: "28px",
              fontSize: "33px",
              fontWeight: 500,
              letterSpacing: "-0.02em",
              color: isSunlight ? "var(--text)" : "#FFFFFF",
              opacity: lightLabelOpacity,
              pointerEvents: "none"
            }}
          >
            Light
          </span>
        </div>

        {/* LIQUID GLASS KNOB: 132 x 160 superellipse overflowing ~36px top/bottom & ~22px past ends */}
        <div
          className="absolute flex items-center justify-center pointer-events-none"
          style={{
            width: "132px",
            height: "160px",
            top: "0px",
            left: "0px",
            transform: "translate3d(" + (22 + knobX - 66).toFixed(2) + "px, 0, 0)",
            borderRadius: "66px / 70px",
            background: isSunlight
              ? "var(--surface)"
              : trackDarkMix < 0.5
                ? "linear-gradient(155deg, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0.12) 48%, rgba(215,212,218,0.28) 100%)"
                : "linear-gradient(155deg, rgba(48,44,48,0.52) 0%, rgba(16,15,18,0.44) 55%, rgba(36,30,26,0.48) 100%)",
            backdropFilter: isSunlight ? "none" : "blur(14px) saturate(145%)",
            WebkitBackdropFilter: isSunlight ? "none" : "blur(14px) saturate(145%)",
            border: isSunlight
              ? "2.5px solid var(--rim)"
              : "1.5px solid " +
                (trackDarkMix < 0.5
                  ? "rgba(255, 255, 255, 0.92)"
                  : "rgba(255, 255, 255, 0.14)"),
            boxShadow: isSunlight
              ? "none"
              : trackDarkMix < 0.5
                ? "0 18px 34px -8px rgba(40, 34, 30, 0.28), inset 0 2px 4px rgba(255, 255, 255, 0.92), inset 0 -4px 10px rgba(255, 255, 255, 0.38)"
                : "0 22px 42px -8px rgba(0, 0, 0, 0.85), inset 0 1px 3px rgba(255, 255, 255, 0.18), inset 0 -6px 14px rgba(0, 0, 0, 0.65)"
          }}
        >
          {/* Curved top & bottom inner lens reflections (Safari/Firefox safe) */}
          {!isSunlight && (
            <svg
              viewBox="0 0 132 160"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={"gold-rim-" + uid} x1="0.2" y1="0.2" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFD9A0" stopOpacity="0" />
                  <stop offset="55%" stopColor="#FFD9A0" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#FFB454" stopOpacity="0.35" />
                </linearGradient>
              </defs>

              {/* Top curved lens cushion */}
              <path
                d="M 22 36 C 40 28, 92 28, 110 36 C 102 12, 86 6, 66 6 C 46 6, 30 12, 22 36 Z"
                fill={trackDarkMix < 0.5 ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.06)"}
                stroke={trackDarkMix < 0.5 ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.14)"}
                strokeWidth="1"
              />
              {/* Bottom curved lens cushion */}
              <path
                d="M 22 124 C 40 132, 92 132, 110 124 C 102 148, 86 154, 66 154 C 46 154, 30 148, 22 124 Z"
                fill={trackDarkMix < 0.5 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.04)"}
                stroke={trackDarkMix < 0.5 ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.10)"}
                strokeWidth="1"
              />
              {/* Lower-right gold rim arc glowing during total eclipse */}
              {eclipseHold > 0.02 && (
                <path
                  d="M 66 158 C 106 158, 130 132, 130 88"
                  fill="none"
                  stroke={"url(#gold-rim-" + uid + ")"}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity={eclipseHold}
                />
              )}
            </svg>
          )}

          {/* SINGLE INLINE SVG CELESTIAL ICON (~40px) WITH MOON MASK */}
          <svg
            width="48"
            height="48"
            viewBox="0 0 40 40"
            className="relative z-10 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <mask id={"eclipse-mask-" + uid}>
                <rect x="-20" y="-20" width="80" height="80" fill="white" />
                <circle cx={maskCx} cy={maskCy} r="10.4" fill="black" />
              </mask>
              <filter id={"corona-bloom-" + uid} x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="2.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Sun rays (retract smoothly between 0.6s and 1.1s) */}
            {rayScale > 0.02 && (
              <g
                stroke={isSunlight ? "var(--text)" : "#FFFFFF"}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity={rayScale}
              >
                {rayAngles.map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const r1 = 13.5;
                  const r2 = 13.5 + 4.2 * rayScale;
                  return (
                    <line
                      key={deg}
                      x1={20 + Math.cos(rad) * r1}
                      y1={20 + Math.sin(rad) * r1}
                      x2={20 + Math.cos(rad) * r2}
                      y2={20 + Math.sin(rad) * r2}
                    />
                  );
                })}
              </g>
            )}

            {/* Gold corona ring + 2 o'clock diamond-ring flare during total eclipse */}
            {eclipseHold > 0.02 && (
              <g opacity={eclipseHold} filter={isSunlight ? undefined : "url(#corona-bloom-" + uid + ")"}>
                <circle
                  cx="20"
                  cy="20"
                  r="11.2"
                  fill="none"
                  stroke="#FFD9A0"
                  strokeWidth="2.1"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="10.1"
                  fill="#0A0908"
                />
                {/* Diamond-ring flare at 2 o'clock (-30deg from +X) */}
                <circle cx="29.4" cy="14.5" r="2.6" fill="#FFF7E6" />
                <path
                  d="M29.4 9.5 L29.4 19.5 M24.4 14.5 L34.4 14.5"
                  stroke="#FFD9A0"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Main white disc masked by the moving moon disc -> Sun, Eclipse Bite, White Crescent */}
            <circle
              cx="20"
              cy="20"
              r="10.5"
              fill={isSunlight ? "var(--text)" : "#FFFFFF"}
              mask={"url(#eclipse-mask-" + uid + ")"}
              opacity={1 - eclipseHold * 0.92}
            />
          </svg>
        </div>
      </div>
    </button>
  );
}
