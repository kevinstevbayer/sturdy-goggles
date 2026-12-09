"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
}

/**
 * Pure helper: determines whether the host should display the "Screen may sleep" warning.
 */
export function shouldShowWakeLockBanner(params: {
  shouldHold: boolean;
  wakeLockActive: boolean;
}): boolean {
  return params.shouldHold && !params.wakeLockActive;
}

/**
 * Acquires Screen Wake Lock while shouldHold is true, re-acquires on visibilitychange
 * and phaseChangeKey changes, and tracks real-time wakeLockActive state for heartbeat().
 */
export function useWakeLockGuard(shouldHold: boolean, phaseChangeKey: string) {
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const acquire = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof document === "undefined") return;
    if (document.visibilityState !== "visible") return;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || typeof nav.wakeLock.request !== "function") {
      setWakeLockActive(false);
      return;
    }
    try {
      if (sentinelRef.current && !sentinelRef.current.released) {
        setWakeLockActive(true);
        return;
      }
      const sentinel = await nav.wakeLock.request("screen");
      sentinelRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.("release", () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const release = useCallback(async () => {
    const s = sentinelRef.current;
    sentinelRef.current = null;
    setWakeLockActive(false);
    if (s && !s.released) {
      try {
        await s.release();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (shouldHold) {
      void acquire();
    } else {
      void release();
    }
  }, [shouldHold, phaseChangeKey, acquire, release]);

  useEffect(() => {
    if (!shouldHold || typeof document === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void acquire();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [shouldHold, acquire]);

  useEffect(() => {
    return () => {
      void release();
    };
  }, [release]);

  return { wakeLockActive, reacquireWakeLock: acquire };
}
