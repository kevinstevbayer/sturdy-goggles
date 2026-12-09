"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Monitors Service Worker updates without ever auto-reloading during an active run.
 * Exposes swUpdateWaiting + applySwUpdate() which sends SKIP_WAITING only when invoked
 * while idle (or refreshes cleanly if no waiting worker is present).
 */
export function useSwUpdate() {
  const [swUpdateWaiting, setSwUpdateWaiting] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userRequestedApplyRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    let active = true;

    const handleControllerChange = () => {
      // Only reload if the user explicitly tapped "Apply update" while idle
      if (userRequestedApplyRef.current) {
        window.location.reload();
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg || !active) return;

        if (reg.waiting) {
          waitingWorkerRef.current = reg.waiting;
          setSwUpdateWaiting(true);
        }

        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller && active) {
              waitingWorkerRef.current = installing;
              setSwUpdateWaiting(true);
            }
          });
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, []);

  const applySwUpdate = useCallback(() => {
    userRequestedApplyRef.current = true;
    const worker = waitingWorkerRef.current;
    if (worker) {
      worker.postMessage({ type: "SKIP_WAITING" });
      // Fallback reload in case controllerchange doesn't fire within 1.5s
      window.setTimeout(() => window.location.reload(), 1500);
    } else {
      window.location.reload();
    }
  }, []);

  return { swUpdateWaiting, applySwUpdate };
}
