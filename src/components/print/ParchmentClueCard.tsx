"use client";

import type { CSSProperties } from "react";
import { ClueIllustration } from "@/components/print/ClueIllustrations";
import type { StationPrintSpec } from "@/lib/print/stationPrintConfig";
import {
  getClueIllustrationForStation,
  stripClueDebugPrefix,
  type QuestTrack
} from "@/lib/quests/catalog";

export type ClueLanguageMode = "both" | "en" | "ta";

interface ParchmentClueCardProps {
  track: QuestTrack;
  spec: StationPrintSpec;
  languageMode: ClueLanguageMode;
  duplexMode?: boolean;
}

/**
 * Computes responsive font sizes (in pt) scaled to the physical card body height
 * and combined text length so longer bilingual clues never clip.
 */
function computeCardTypography(
  bodyHeightMm: number,
  enText: string,
  taText: string,
  languageMode: ClueLanguageMode
): { enPt: number; taPt: number; lineHeight: number } {
  const combinedLen =
    (languageMode === "ta" ? 0 : enText.length) +
    (languageMode === "en" ? 0 : taText.length);

  if (bodyHeightMm <= 54) {
    // Compact strip (S1, S3)
    if (languageMode === "both") {
      if (combinedLen > 175) return { enPt: 7.4, taPt: 6.6, lineHeight: 1.24 };
      if (combinedLen > 140) return { enPt: 7.9, taPt: 7.1, lineHeight: 1.26 };
      return { enPt: 8.4, taPt: 7.5, lineHeight: 1.28 };
    }
    return { enPt: 10.0, taPt: 9.2, lineHeight: 1.32 };
  }

  if (bodyHeightMm <= 70) {
    // Flat card or folded tent half (S2, S4)
    if (languageMode === "both") {
      if (combinedLen > 175) return { enPt: 8.3, taPt: 7.4, lineHeight: 1.28 };
      return { enPt: 8.9, taPt: 7.9, lineHeight: 1.32 };
    }
    return { enPt: 10.8, taPt: 9.8, lineHeight: 1.35 };
  }

  // Tall body (S5 envelope body ~96mm)
  if (languageMode === "both") {
    return { enPt: 9.8, taPt: 8.7, lineHeight: 1.36 };
  }
  return { enPt: 11.8, taPt: 10.6, lineHeight: 1.4 };
}

/**
 * Neutral wax-seal SVG (deliberately contains NO logo, wordmark, or event name text).
 */
function NeutralWaxSeal({ size = 24 }: { size?: number }) {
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
        fillOpacity="0.88"
        stroke="#5c1b15"
        strokeWidth="1.2"
      />
      <circle cx="18" cy="18" r="10.2" stroke="#e8c8a0" strokeOpacity="0.65" strokeWidth="1" />
      <circle cx="18" cy="18" r="7.2" stroke="#5c1b15" strokeOpacity="0.55" strokeWidth="0.9" strokeDasharray="2 1.8" />
      {/* Small compass-star emboss (no text/logo) */}
      <path d="M18 13l1.3 3.7L23 18l-3.7 1.3L18 23l-1.3-3.7L13 18l3.7-1.3L18 13Z" fill="#f3dfc1" fillOpacity="0.78" />
    </svg>
  );
}

/**
 * Small edge compass rose watermark for treasure-map flavor.
 */
function MiniCompassRose() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b4a2b" strokeOpacity="0.45" strokeWidth="1.2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v18M3 12h18" strokeOpacity="0.35" />
      <path d="M12 5l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" fill="#6b4a2b" fillOpacity="0.18" />
    </svg>
  );
}

export function ParchmentClueCard({
  track,
  spec,
  languageMode,
  duplexMode = false
}: ParchmentClueCardProps) {
  const stId = spec.stationId;
  // HARD RULE 1 & 2: Strip "[T01 · S1]" at render time, keep rest verbatim
  const enText = stripClueDebugPrefix(track.clues[stId]);
  const taText = track.clues_ta[stId];
  const illustrationKey = getClueIllustrationForStation(track, stId);

  // Subtle parchment tint + gentle inner artwork tilt (±0.6deg) while keeping cut box 100% square
  const toneClass = "parchment-tone-" + (track.id % 3);
  const innerTiltDeg = track.id % 3 === 0 ? 0.55 : track.id % 3 === 1 ? -0.55 : 0;

  const isEnvelope = spec.foldStyle === "envelope";
  const isTent = spec.foldStyle === "tent";
  const flapMm = isEnvelope ? (spec.flapHeightMm ?? 30) : 0;
  const bodyHeightMm = isEnvelope
    ? spec.cardHeightMm - flapMm
    : isTent
      ? spec.cardHeightMm / 2
      : spec.cardHeightMm;

  const typo = computeCardTypography(bodyHeightMm, enText, taText, languageMode);
  const compact = bodyHeightMm <= 56;
  const trimTag = "T" + String(track.id).padStart(2, "0");

  const outerStyle: CSSProperties = {
    width: spec.cardWidthMm + "mm",
    height: spec.cardHeightMm + "mm"
  };

  return (
    <div className="clue-cut-cell" style={outerStyle}>
      {/* Disposable trim-margin tag OUTSIDE the cut line (trimmed off when cutting) */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-3.6mm",
          left: "1mm",
          fontSize: "5.5pt",
          lineHeight: 1,
          fontFamily: "ui-monospace, monospace",
          color: "#8a8178",
          letterSpacing: "0.04em",
          userSelect: "none"
        }}
      >
        {trimTag}
      </span>

      {/* Corner crop marks outside cut boundary */}
      {spec.cutMarks && (
        <>
          <span aria-hidden="true" style={{ position: "absolute", top: "-2.5mm", left: "0", width: "0.25mm", height: "2mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", top: "0", left: "-2.5mm", width: "2mm", height: "0.25mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", top: "-2.5mm", right: "0", width: "0.25mm", height: "2mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", top: "0", right: "-2.5mm", width: "2mm", height: "0.25mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", bottom: "-2.5mm", left: "0", width: "0.25mm", height: "2mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", bottom: "0", left: "-2.5mm", width: "2mm", height: "0.25mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", bottom: "-2.5mm", right: "0", width: "0.25mm", height: "2mm", background: "#78716c" }} />
          <span aria-hidden="true" style={{ position: "absolute", bottom: "0", right: "-2.5mm", width: "2mm", height: "0.25mm", background: "#78716c" }} />
        </>
      )}

      {/* Square cut-line frame (light dashed cut guide) */}
      <div
        className={"w-full h-full flex flex-col relative overflow-hidden " + toneClass}
        style={{
          border: "0.3mm dashed rgba(110, 78, 46, 0.45)",
          boxSizing: "border-box"
        }}
      >
        {/* ENVELOPE TOP FLAP (when foldStyle === 'envelope') */}
        {isEnvelope && (
          <div
            style={{
              height: flapMm + "mm",
              borderBottom: "0.35mm dashed rgba(107, 74, 43, 0.65)",
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(168, 124, 68, 0.08)"
            }}
          >
            {/* Subtle angled flap crease guides */}
            <svg
              viewBox="0 0 100 30"
              preserveAspectRatio="none"
              aria-hidden="true"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
            >
              <path
                d="M 2 29 L 12 4 L 88 4 L 98 29"
                fill="none"
                stroke="#6b4a2b"
                strokeOpacity="0.32"
                strokeWidth="0.6"
                strokeDasharray="2 1.5"
              />
            </svg>
            {!duplexMode && <NeutralWaxSeal size={28} />}
          </div>
        )}

        {/* TENT TOP HALF (when foldStyle === 'tent') — decorative sealed cover when folded */}
        {isTent && (
          <div
            style={{
              height: "50%",
              borderBottom: "0.35mm dashed rgba(107, 74, 43, 0.65)",
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "2.5mm",
              padding: "4mm"
            }}
          >
            {/* Decorative dotted trail + X mark on the folded front cover */}
            <svg
              viewBox="0 0 120 40"
              aria-hidden="true"
              style={{ width: "54mm", height: "16mm" }}
            >
              <path
                d="M 10 26 C 32 8, 56 34, 82 18 C 94 11, 102 15, 108 20"
                fill="none"
                stroke="#6b4a2b"
                strokeOpacity="0.55"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                strokeLinecap="round"
              />
              <path
                d="M 104 15 L 113 24 M 113 15 L 104 24"
                stroke="#8c2f27"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
            <NeutralWaxSeal size={28} />
          </div>
        )}

        {/* MAIN CLUE BODY */}
        <div
          style={{
            flex: 1,
            position: "relative",
            padding: compact ? "2.8mm 4mm" : "4mm 5mm",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "center",
            textAlign: "center",
            transform: innerTiltDeg !== 0 ? "rotate(" + innerTiltDeg + "deg)" : undefined
          }}
        >
          {/* Vector deckled / aged inner border + corner flourishes */}
          <svg
            viewBox="0 0 200 120"
            preserveAspectRatio="none"
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: "1.6mm",
              width: "calc(100% - 3.2mm)",
              height: "calc(100% - 3.2mm)",
              pointerEvents: "none"
            }}
          >
            {/* Hand-drawn slightly uneven deckled edge path */}
            <path
              d="M 5 3 L 45 2.4 L 98 3.2 L 152 2.5 L 195 3.3 L 197 40 L 196.4 82 L 197.2 116 L 154 117.4 L 102 116.6 L 48 117.5 L 4 116.5 L 2.8 78 L 3.5 38 Z"
              fill="none"
              stroke="#6b4a2b"
              strokeOpacity="0.55"
              strokeWidth="1.1"
            />
            <rect
              x="6.5"
              y="6"
              width="187"
              height="108"
              rx="2"
              fill="none"
              stroke="#6b4a2b"
              strokeOpacity="0.28"
              strokeWidth="0.6"
            />
            {/* Corner flourishes */}
            <path d="M 8 15 L 8 8 L 15 8" fill="none" stroke="#6b4a2b" strokeOpacity="0.65" strokeWidth="1.2" />
            <path d="M 185 8 L 192 8 L 192 15" fill="none" stroke="#6b4a2b" strokeOpacity="0.65" strokeWidth="1.2" />
            <path d="M 8 105 L 8 112 L 15 112" fill="none" stroke="#6b4a2b" strokeOpacity="0.65" strokeWidth="1.2" />
            <path d="M 185 112 L 192 112 L 192 105" fill="none" stroke="#6b4a2b" strokeOpacity="0.65" strokeWidth="1.2" />
          </svg>

          {/* Top edge decoration: Compass rose + themed biblical SVG illustration + dotted trail & X */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 1.5mm",
              zIndex: 1
            }}
          >
            <MiniCompassRose />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "2mm",
                color: "#4a3019"
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: compact ? "8mm" : "12mm",
                  borderBottom: "0.35mm dotted rgba(107, 74, 43, 0.55)"
                }}
              />
              <ClueIllustration
                kind={illustrationKey}
                className={compact ? "w-5 h-5" : "w-6 h-6"}
              />
              <span
                aria-hidden="true"
                style={{
                  width: compact ? "8mm" : "12mm",
                  borderBottom: "0.35mm dotted rgba(107, 74, 43, 0.55)"
                }}
              />
            </div>

            {/* Small red-brown "X" treasure mark */}
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M 4 4 L 12 12 M 12 4 L 4 12"
                stroke="#8c2f27"
                strokeOpacity="0.72"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* HERO: Bilingual Clue Text (verbatim English + Tamil) */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              gap: compact ? "1.3mm" : "2mm",
              padding: "0.8mm 2mm",
              color: "#2b190c",
              zIndex: 1
            }}
          >
            {languageMode !== "ta" && (
              <p
                className="clue-font-en"
                style={{
                  fontSize: typo.enPt + "pt",
                  lineHeight: typo.lineHeight,
                  fontWeight: 600,
                  margin: 0
                }}
              >
                {enText}
              </p>
            )}

            {languageMode === "both" && (
              <div
                aria-hidden="true"
                style={{
                  width: "22mm",
                  height: "0.3mm",
                  background: "linear-gradient(90deg, transparent, rgba(107,74,43,0.55), transparent)"
                }}
              />
            )}

            {languageMode !== "en" && (
              <p
                className="clue-font-ta"
                style={{
                  fontSize: typo.taPt + "pt",
                  lineHeight: typo.lineHeight,
                  fontWeight: 500,
                  color: "#3b2413",
                  margin: 0
                }}
              >
                {taText}
              </p>
            )}
          </div>

          {/* Bottom edge accent: subtle dotted trail + neutral wax seal (on flat/strip cards) */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "2mm",
              zIndex: 1
            }}
          >
            <svg width="44" height="8" viewBox="0 0 44 8" fill="none" aria-hidden="true">
              <path
                d="M 2 4 Q 12 1, 22 4 T 42 4"
                stroke="#6b4a2b"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="2.2 2"
                strokeLinecap="round"
              />
            </svg>
            {!isEnvelope && !isTent && <NeutralWaxSeal size={compact ? 17 : 21} />}
            <svg width="44" height="8" viewBox="0 0 44 8" fill="none" aria-hidden="true">
              <path
                d="M 2 4 Q 12 7, 22 4 T 42 4"
                stroke="#6b4a2b"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="2.2 2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
