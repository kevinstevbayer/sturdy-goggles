"use client";

import type { CSSProperties } from "react";
import type { StationPrintSpec } from "@/lib/print/stationPrintConfig";
import type { QuestTrack } from "@/lib/quests/catalog";

interface ParchmentCardBackProps {
  track: QuestTrack;
  spec: StationPrintSpec;
}

function NeutralWaxSeal({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M18 2.5c2.2 0 3.7 1.4 5.6 1.9 1.9.5 4-.1 5.5 1.3 1.5 1.4 1 3.5 1.7 5.4.7 1.9 2.2 3.3 2.2 5.4 0 2.1-1.5 3.6-2 5.5-.5 1.9.1 4-1.3 5.5-1.4 1.5-3.5 1-5.4 1.7-1.9.7-3.3 2.3-5.4 2.3-2.1 0-3.6-1.5-5.5-2-1.9-.5-4 .1-5.5-1.3-1.5-1.4-1-3.5-1.7-5.4C4.5 21 3 19.6 3 17.5c0-2.1 1.5-3.6 2-5.5.5-1.9-.1-4 1.3-5.5 1.4-1.5 3.5-1 5.4-1.7C13.6 4.1 15.8 2.5 18 2.5Z"
        fill="#8c2f27"
        fillOpacity="0.9"
        stroke="#5c1b15"
        strokeWidth="1.2"
      />
      <circle cx="18" cy="18" r="10.2" stroke="#e8c8a0" strokeOpacity="0.65" strokeWidth="1" />
      <circle cx="18" cy="18" r="7.2" stroke="#5c1b15" strokeOpacity="0.55" strokeWidth="0.9" strokeDasharray="2 1.8" />
      <path
        d="M18 13l1.3 3.7L23 18l-3.7 1.3L18 23l-1.3-3.7L13 18l3.7-1.3L18 13Z"
        fill="#f3dfc1"
        fillOpacity="0.82"
      />
    </svg>
  );
}

function CompassWatermark({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="#6b4a2b"
      strokeOpacity="0.4"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="18" />
      <circle cx="24" cy="24" r="14.5" strokeDasharray="2 2.5" strokeOpacity="0.35" />
      <path d="M24 4v40M4 24h40" strokeOpacity="0.3" />
      <path
        d="M24 9l3.6 11.4L39 24l-11.4 3.6L24 39l-3.6-11.4L9 24l11.4-3.6L24 9Z"
        fill="#6b4a2b"
        fillOpacity="0.16"
      />
    </svg>
  );
}

/**
 * Matching double-sided parchment back for ParchmentClueCard.
 * Printed on the reverse side (Flip on long edge) so folding the flap or card shut
 * puts the aged parchment, treasure-map trail, and red wax seal cleanly on the OUTSIDE.
 * Contains zero track/station/envelope labels inside the cut area.
 */
export function ParchmentCardBack({ track, spec }: ParchmentCardBackProps) {
  const toneClass = "parchment-tone-" + (track.id % 3);
  const isEnvelope = spec.foldStyle === "envelope";
  const isTent = spec.foldStyle === "tent";
  const flapMm = isEnvelope ? (spec.flapHeightMm ?? 30) : 0;
  const compact = spec.cardHeightMm <= 56;
  const trimTag = "T" + String(track.id).padStart(2, "0") + " BACK";

  const outerStyle: CSSProperties = {
    width: spec.cardWidthMm + "mm",
    height: spec.cardHeightMm + "mm"
  };

  return (
    <div className="clue-cut-cell" style={outerStyle}>
      {/* Disposable trim-margin tag OUTSIDE the cut boundary */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-3.6mm",
          right: "1mm",
          fontSize: "5.2pt",
          lineHeight: 1,
          fontFamily: "ui-monospace, monospace",
          color: "#8a8178",
          letterSpacing: "0.04em",
          userSelect: "none"
        }}
      >
        {trimTag}
      </span>

      {/* Matching outer parchment surface (slightly inset bleed-safe cut guide) */}
      <div
        className={"w-full h-full flex flex-col relative overflow-hidden " + toneClass}
        style={{
          border: "0.25mm dashed rgba(110, 78, 46, 0.28)",
          boxSizing: "border-box"
        }}
      >
        {/* ENVELOPE BACK: Top 30mm is the OUTSIDE of the folded-down flap (rotated 180deg) */}
        {isEnvelope ? (
          <>
            <div
              style={{
                height: flapMm + "mm",
                borderBottom: "0.35mm dashed rgba(107, 74, 43, 0.55)",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(168, 124, 68, 0.1)",
                transform: "rotate(180deg)"
              }}
            >
              {/* Angled V-flap envelope border pointing toward the wax seal when folded down */}
              <svg
                viewBox="0 0 100 32"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
              >
                <path
                  d="M 2 2 L 42 28 Q 50 31, 58 28 L 98 2"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.52"
                  strokeWidth="0.9"
                />
                <path
                  d="M 7 2 L 44 25 Q 50 28, 56 25 L 93 2"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.32"
                  strokeWidth="0.5"
                  strokeDasharray="2 1.8"
                />
              </svg>
              <div style={{ marginTop: "4mm", zIndex: 1 }}>
                <NeutralWaxSeal size={28} />
              </div>
            </div>

            {/* Bottom 96mm: Back of the sealed envelope */}
            <div
              style={{
                flex: 1,
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4mm",
                padding: "6mm"
              }}
            >
              <svg
                viewBox="0 0 200 160"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: "2.5mm",
                  width: "calc(100% - 5mm)",
                  height: "calc(100% - 5mm)",
                  pointerEvents: "none"
                }}
              >
                <rect
                  x="4"
                  y="4"
                  width="192"
                  height="152"
                  rx="2"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.42"
                  strokeWidth="1"
                />
                <rect
                  x="9"
                  y="9"
                  width="182"
                  height="142"
                  rx="1.5"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.25"
                  strokeWidth="0.6"
                  strokeDasharray="3 2.5"
                />
              </svg>
              <CompassWatermark size={52} />
              <svg viewBox="0 0 120 24" aria-hidden="true" style={{ width: "44mm", height: "9mm" }}>
                <path
                  d="M 8 14 C 30 3, 56 22, 84 10 C 95 6, 103 9, 108 13"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.5"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  strokeLinecap="round"
                />
                <path
                  d="M 105 9 L 113 17 M 113 9 L 105 17"
                  stroke="#8c2f27"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </>
        ) : isTent ? (
          /* TENT / FOLD-IN-HALF BACK: Top 50% rotates 180deg to become the sealed front cover */
          <>
            <div
              style={{
                height: "50%",
                borderBottom: "0.35mm dashed rgba(107, 74, 43, 0.55)",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "3mm",
                padding: "5mm",
                transform: "rotate(180deg)"
              }}
            >
              <svg
                viewBox="0 0 200 120"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: "2mm",
                  width: "calc(100% - 4mm)",
                  height: "calc(100% - 4mm)"
                }}
              >
                <rect x="4" y="4" width="192" height="112" rx="2" fill="none" stroke="#6b4a2b" strokeOpacity="0.45" strokeWidth="1" />
              </svg>
              <svg viewBox="0 0 120 34" aria-hidden="true" style={{ width: "52mm", height: "14mm" }}>
                <path
                  d="M 10 22 C 32 6, 56 30, 82 15 C 94 9, 102 13, 108 18"
                  fill="none"
                  stroke="#6b4a2b"
                  strokeOpacity="0.55"
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                  strokeLinecap="round"
                />
                <path
                  d="M 104 13 L 113 22 M 113 13 L 104 22"
                  stroke="#8c2f27"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </svg>
              <NeutralWaxSeal size={30} />
            </div>

            <div
              style={{
                height: "50%",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "5mm"
              }}
            >
              <svg
                viewBox="0 0 200 120"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: "2mm",
                  width: "calc(100% - 4mm)",
                  height: "calc(100% - 4mm)"
                }}
              >
                <rect x="4" y="4" width="192" height="112" rx="2" fill="none" stroke="#6b4a2b" strokeOpacity="0.38" strokeWidth="1" />
              </svg>
              <CompassWatermark size={46} />
            </div>
          </>
        ) : (
          /* FLAT / STRIP BACK: Full aged parchment treasure-map back with centered wax seal */
          <div
            style={{
              flex: 1,
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: compact ? "2mm" : "3mm",
              padding: "4mm"
            }}
          >
            <svg
              viewBox="0 0 200 120"
              preserveAspectRatio="none"
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: "2mm",
                width: "calc(100% - 4mm)",
                height: "calc(100% - 4mm)",
                pointerEvents: "none"
              }}
            >
              <rect
                x="4"
                y="4"
                width="192"
                height="112"
                rx="2"
                fill="none"
                stroke="#6b4a2b"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <rect
                x="9"
                y="9"
                width="182"
                height="102"
                rx="1.5"
                fill="none"
                stroke="#6b4a2b"
                strokeOpacity="0.25"
                strokeWidth="0.6"
                strokeDasharray="3 2.5"
              />
            </svg>
            <div style={{ display: "flex", alignItems: "center", gap: "4mm", zIndex: 1 }}>
              <svg width="32" height="10" viewBox="0 0 32 10" fill="none" aria-hidden="true">
                <path
                  d="M 2 5 Q 10 1, 18 5 T 30 5"
                  stroke="#6b4a2b"
                  strokeOpacity="0.48"
                  strokeWidth="1.2"
                  strokeDasharray="2.5 2.2"
                />
              </svg>
              <NeutralWaxSeal size={compact ? 24 : 30} />
              <svg width="32" height="10" viewBox="0 0 32 10" fill="none" aria-hidden="true">
                <path
                  d="M 2 5 Q 10 9, 18 5 T 30 5"
                  stroke="#6b4a2b"
                  strokeOpacity="0.48"
                  strokeWidth="1.2"
                  strokeDasharray="2.5 2.2"
                />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
