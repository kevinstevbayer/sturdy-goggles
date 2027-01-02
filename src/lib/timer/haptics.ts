export type HapticEventKind = "start" | "stop" | "cap" | "tick";

export interface DeviceFeedbackPrefs {
  /** Master per-device vibration toggle (Start, Stop, Time Cap). */
  vibrationEnabled: boolean;
  /** Subtle per-second haptic tick while timer is running. */
  tickVibrationEnabled: boolean;
  /** Optional Web Audio beep fallback (useful outdoors & on iPhone Safari). */
  beepEnabled: boolean;
}

export const HAPTIC_PATTERNS: Record<HapticEventKind, number[]> = {
  // Short single pulse on Start
  start: [40],
  // Double pulse on Stop
  stop: [45, 70, 45],
  // Distinct long triple-pulse pattern at Time Cap
  cap: [260, 120, 260, 120, 380],
  // Subtle micro-pulse on each whole-second timer tick
  tick: [15]
};

const PREFS_KEY = "th2027_device_feedback_prefs";

export const DEFAULT_FEEDBACK_PREFS: DeviceFeedbackPrefs = {
  vibrationEnabled: true,
  tickVibrationEnabled: true,
  beepEnabled: false
};

export function loadDeviceFeedbackPrefs(): DeviceFeedbackPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_FEEDBACK_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_FEEDBACK_PREFS };
    const parsed = JSON.parse(raw) as Partial<DeviceFeedbackPrefs>;
    return {
      vibrationEnabled:
        typeof parsed.vibrationEnabled === "boolean"
          ? parsed.vibrationEnabled
          : DEFAULT_FEEDBACK_PREFS.vibrationEnabled,
      tickVibrationEnabled:
        typeof parsed.tickVibrationEnabled === "boolean"
          ? parsed.tickVibrationEnabled
          : DEFAULT_FEEDBACK_PREFS.tickVibrationEnabled,
      beepEnabled:
        typeof parsed.beepEnabled === "boolean"
          ? parsed.beepEnabled
          : DEFAULT_FEEDBACK_PREFS.beepEnabled
    };
  } catch {
    return { ...DEFAULT_FEEDBACK_PREFS };
  }
}

export function saveDeviceFeedbackPrefs(prefs: DeviceFeedbackPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Non-fatal
  }
}

/**
 * Feature-detects navigator.vibrate safely (returns false on iPhone Safari / desktop).
 */
export function isVibrationSupported(
  nav: { vibrate?: unknown } | undefined = typeof navigator !== "undefined" ? navigator : undefined
): boolean {
  return Boolean(nav && typeof nav.vibrate === "function");
}

/**
 * Triggers hardware vibration safely with feature detection.
 * NEVER throws and NEVER blocks timer logic.
 */
export function triggerVibration(
  kind: HapticEventKind,
  prefs: DeviceFeedbackPrefs,
  nav: { vibrate?: (pattern: number | number[]) => boolean } | undefined =
    typeof navigator !== "undefined" ? navigator : undefined
): boolean {
  if (!prefs.vibrationEnabled) return false;
  if (kind === "tick" && !prefs.tickVibrationEnabled) return false;
  if (!isVibrationSupported(nav)) return false;
  try {
    return Boolean(nav!.vibrate!(HAPTIC_PATTERNS[kind]));
  } catch {
    return false;
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextSafe(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Plays an optional short Web Audio tone (works on iPhone Safari after user gesture).
 * NEVER throws and NEVER blocks timer logic.
 */
export function playOptionalBeep(kind: HapticEventKind, prefs: DeviceFeedbackPrefs): boolean {
  if (!prefs.beepEnabled) return false;
  const ctx = getAudioContextSafe();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const tones: { offsetS: number; freqHz: number; durS: number; gain: number }[] =
      kind === "start"
        ? [{ offsetS: 0, freqHz: 880, durS: 0.08, gain: 0.14 }]
        : kind === "stop"
          ? [
              { offsetS: 0, freqHz: 740, durS: 0.07, gain: 0.14 },
              { offsetS: 0.11, freqHz: 988, durS: 0.09, gain: 0.14 }
            ]
          : kind === "cap"
            ? [
                { offsetS: 0, freqHz: 520, durS: 0.2, gain: 0.18 },
                { offsetS: 0.28, freqHz: 520, durS: 0.2, gain: 0.18 },
                { offsetS: 0.56, freqHz: 440, durS: 0.32, gain: 0.2 }
              ]
            : [{ offsetS: 0, freqHz: 1180, durS: 0.025, gain: 0.05 }];

    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = kind === "cap" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(tone.freqHz, now + tone.offsetS);
      gainNode.gain.setValueAtTime(tone.gain, now + tone.offsetS);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + tone.offsetS + tone.durS);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + tone.offsetS);
      osc.stop(now + tone.offsetS + tone.durS + 0.01);
    }
    return true;
  } catch {
    return false;
  }
}

export interface TimerFeedbackTracker {
  /** Returns true only the FIRST time a state-change event fires for a given runId. */
  shouldFireStateEvent: (runId: string, kind: "start" | "stop" | "cap") => boolean;
  /** Returns true only ONCE per whole elapsed second (>0) for a given runId. */
  shouldFireSecondTick: (runId: string, elapsedMs: number) => boolean;
  reset: () => void;
}

/**
 * Pure once-per-state-change and once-per-second deduplication guard.
 * Guarantees React re-renders or interval jitter never double-trigger vibration/flash/beep.
 */
export function createTimerFeedbackTracker(): TimerFeedbackTracker {
  const firedEvents = new Set<string>();
  let lastTickRunId: string | null = null;
  let lastTickSecond = 0;

  return {
    shouldFireStateEvent(runId: string, kind: "start" | "stop" | "cap"): boolean {
      const key = runId + ":" + kind;
      if (firedEvents.has(key)) return false;
      firedEvents.add(key);
      return true;
    },
    shouldFireSecondTick(runId: string, elapsedMs: number): boolean {
      if (!runId || !Number.isFinite(elapsedMs) || elapsedMs < 1000) return false;
      const wholeSec = Math.floor(elapsedMs / 1000);
      if (lastTickRunId !== runId) {
        lastTickRunId = runId;
        lastTickSecond = wholeSec;
        return true;
      }
      if (wholeSec > lastTickSecond) {
        lastTickSecond = wholeSec;
        return true;
      }
      return false;
    },
    reset(): void {
      firedEvents.clear();
      lastTickRunId = null;
      lastTickSecond = 0;
    }
  };
}
