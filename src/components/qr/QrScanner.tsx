"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { t } from "@/lib/i18n";

interface QrScannerProps {
  onScan: (rawText: string) => void;
  onClose?: () => void;
  compact?: boolean;
}

export function QrScanner({ onScan, onClose, compact = false }: QrScannerProps) {
  const [manualCode, setManualCode] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const firedRef = useRef(false);

  useEffect(() => {
    let active = true;
    let controls: { stop: () => void } | null = null;

    async function start() {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader();
        if (!videoRef.current || !active) return;

        controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: { facingMode: { ideal: "environment" } }
          },
          videoRef.current,
          (result) => {
            if (!active || firedRef.current || !result) return;
            const text = result.getText().trim();
            if (text) {
              firedRef.current = true;
              onScan(text);
            }
          }
        );
      } catch {
        if (active) setErrorMsg(t("host.camera_error"));
      }
    }

    void start();

    return () => {
      active = false;
      controls?.stop();
    };
  }, [onScan]);

  return (
    <div className="glass-card overflow-hidden ">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--rim-subtle)]">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Camera className="w-4 h-4 text-[var(--accent)]" />
          <span>{t("host.scan_camera")}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2.5 rounded-[24px] border border-[var(--rim-subtle)] text-xs font-medium inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t("common.close")}</span>
          </button>
        )}
      </div>

      {errorMsg ? (
        <p className="p-4 text-sm text-[var(--danger)] text-center">{errorMsg}</p>
      ) : (
        <div className={"relative bg-black " + (compact ? "h-44" : "h-60")}>
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-6 border-2 border-white/70 rounded-[24px]" />
        </div>
      )}
    
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned = manualCode.trim();
          if (!cleaned) return;
          onScan(cleaned);
          setManualCode("");
        }}
        className="mt-2 flex items-center gap-2 p-2 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)]"
      >
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Or type team # / QR code manually"
          aria-label="Manual code entry"
          autoComplete="off"
          className="flex-1 min-w-0 h-10 px-3 rounded-full border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm text-[var(--text)]"
        />
        <button
          type="submit"
          disabled={!manualCode.trim()}
          className="h-10 px-4 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold disabled:opacity-40 shrink-0"
        >
          Enter
        </button>
      </form>
    </div>
  );
}
