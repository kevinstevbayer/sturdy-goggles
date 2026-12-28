"use client";

import type { CSSProperties } from "react";
import type { ClueLanguageMode } from "@/components/print/ParchmentClueCard";
import { TreasureMapJigsawSvg } from "@/components/print/TreasureMapJigsaw";
import {
  BOX_KEYS,
  buildPrintableJigsawCards,
  CORE_STATIONS,
  SILENT_WITNESS_BOXES,
  type BoxKey,
  type CoreStationNum,
  type PrintableJigsawCardItem
} from "@/lib/quests/silentWitness";

export type SilentWitnessSubMode = "preview" | "cards" | "verdict" | "judges_key";

interface SilentWitnessPrintablesProps {
  subMode: SilentWitnessSubMode;
  boxFilter: "ALL" | BoxKey;
  stationFilter: "ALL" | CoreStationNum;
  copyMode: "sample_1" | "full_776";
  languageMode: ClueLanguageMode;
  duplexBacks: boolean;
}

function paginateCards<T>(items: T[], perPage: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }
  return pages;
}

/**
 * Mirrors each 2-column row horizontally (padding incomplete last row with null)
 * so duplex "Flip on long edge" aligns every etched jigsaw back directly behind its riddle front.
 */
function mirrorRowsForLongEdge<T>(pageItems: T[], cols: number): (T | null)[] {
  const out: (T | null)[] = [];
  for (let i = 0; i < pageItems.length; i += cols) {
    const row: (T | null)[] = pageItems.slice(i, i + cols);
    while (row.length < cols) row.push(null);
    row.reverse();
    out.push(...row);
  }
  return out;
}

function computeRiddleFontPts(
  en: string,
  ta: string,
  lang: ClueLanguageMode
): { enPt: number; taPt: number } {
  if (lang === "en") return { enPt: 9.2, taPt: 0 };
  if (lang === "ta") return { enPt: 0, taPt: 8.6 };
  const total = en.length + ta.length;
  if (total > 290) return { enPt: 6.9, taPt: 6.2 };
  if (total > 250) return { enPt: 7.2, taPt: 6.5 };
  return { enPt: 7.6, taPt: 6.8 };
}

function CropMarks() {
  const bar: CSSProperties = { position: "absolute", background: "#78716c" };
  return (
    <>
      <span aria-hidden="true" style={{ ...bar, top: "-2.5mm", left: 0, width: "0.25mm", height: "2mm" }} />
      <span aria-hidden="true" style={{ ...bar, top: 0, left: "-2.5mm", width: "2mm", height: "0.25mm" }} />
      <span aria-hidden="true" style={{ ...bar, top: "-2.5mm", right: 0, width: "0.25mm", height: "2mm" }} />
      <span aria-hidden="true" style={{ ...bar, top: 0, right: "-2.5mm", width: "2mm", height: "0.25mm" }} />
      <span aria-hidden="true" style={{ ...bar, bottom: "-2.5mm", left: 0, width: "0.25mm", height: "2mm" }} />
      <span aria-hidden="true" style={{ ...bar, bottom: 0, left: "-2.5mm", width: "2mm", height: "0.25mm" }} />
      <span aria-hidden="true" style={{ ...bar, bottom: "-2.5mm", right: 0, width: "0.25mm", height: "2mm" }} />
      <span aria-hidden="true" style={{ ...bar, bottom: 0, right: "-2.5mm", width: "2mm", height: "0.25mm" }} />
    </>
  );
}

/**
 * FRONT SIDE OF A 74 x 74 mm SQUARE CARD:
 * Hard bilingual "Silent Witness" riddle. Zero character names, zero box/station tags inside cut line.
 */
function SilentWitnessRiddleFront({
  item,
  languageMode
}: {
  item: PrintableJigsawCardItem;
  languageMode: ClueLanguageMode;
}) {
  const { enPt, taPt } = computeRiddleFontPts(item.riddle.en, item.riddle.ta, languageMode);
  const trimTag = item.boxSymbol + "-S" + item.stationId + " (#" + item.copyIndex + ")";

  return (
    <div className="clue-cut-cell" style={{ width: "74mm", height: "74mm" }}>
      {/* Disposable organizer sort tag OUTSIDE the cut boundary */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-3.6mm",
          left: "1mm",
          fontSize: "5.5pt",
          fontFamily: "ui-monospace, monospace",
          color: "#78716c",
          userSelect: "none"
        }}
      >
        {trimTag}
      </span>
      <CropMarks />

      <div
        className="w-full h-full parchment-tone-0 relative overflow-hidden flex flex-col justify-between items-center text-center"
        style={{
          border: "0.3mm dashed rgba(107, 74, 43, 0.5)",
          boxSizing: "border-box",
          padding: "4.2mm 4.6mm"
        }}
      >
        {/* Engraved Copperplate double border + corner ornaments */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ position: "absolute", inset: "1.8mm", width: "calc(100% - 3.6mm)", height: "calc(100% - 3.6mm)", pointerEvents: "none" }}
        >
          <rect x="1.5" y="1.5" width="97" height="97" fill="none" stroke="#4a3019" strokeOpacity="0.65" strokeWidth="0.9" />
          <rect x="4" y="4" width="92" height="92" fill="none" stroke={item.accentHex} strokeOpacity="0.38" strokeWidth="0.5" strokeDasharray="2 1.5" />
          <circle cx="4" cy="4" r="1.4" fill={item.accentHex} fillOpacity="0.7" />
          <circle cx="96" cy="4" r="1.4" fill={item.accentHex} fillOpacity="0.7" />
          <circle cx="4" cy="96" r="1.4" fill={item.accentHex} fillOpacity="0.7" />
          <circle cx="96" cy="96" r="1.4" fill={item.accentHex} fillOpacity="0.7" />
        </svg>

        {/* Subtle top compass divider */}
        <div style={{ display: "flex", alignItems: "center", gap: "2.5mm", zIndex: 1 }}>
          <span style={{ width: "12mm", borderBottom: "0.3mm solid rgba(74, 48, 25, 0.45)" }} />
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <polygon points="8,1 10,6 15,8 10,10 8,15 6,10 1,8 6,6" fill={item.accentHex} fillOpacity="0.8" />
          </svg>
          <span style={{ width: "12mm", borderBottom: "0.3mm solid rgba(74, 48, 25, 0.45)" }} />
        </div>

        {/* Center Bilingual Riddle */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            gap: "2mm",
            padding: "1mm 0.8mm",
            zIndex: 1
          }}
        >
          {languageMode !== "ta" && (
            <p
              className="clue-font-en"
              style={{
                margin: 0,
                fontSize: enPt + "pt",
                lineHeight: 1.32,
                fontWeight: 600,
                color: "#22150c"
              }}
            >
              &ldquo;{item.riddle.en}&rdquo;
            </p>
          )}

          {languageMode === "both" && (
            <div style={{ width: "18mm", height: "0.3mm", backgroundColor: "#b59876" }} />
          )}

          {languageMode !== "en" && (
            <p
              className="clue-font-ta"
              style={{
                margin: 0,
                fontSize: taPt + "pt",
                lineHeight: 1.34,
                fontWeight: 500,
                color: "#362213"
              }}
            >
              &ldquo;{item.riddle.ta}&rdquo;
            </p>
          )}
        </div>

        {/* Subtle bottom witness mark */}
        <div style={{ display: "flex", alignItems: "center", gap: "2mm", zIndex: 1 }}>
          <span style={{ width: "10mm", borderBottom: "0.3mm dotted rgba(74, 48, 25, 0.5)" }} />
          <span
            className="clue-font-en"
            style={{ fontSize: "5.5pt", letterSpacing: "0.18em", color: "#6b4a2b", textTransform: "uppercase" }}
          >
            SILENT WITNESS
          </span>
          <span style={{ width: "10mm", borderBottom: "0.3mm dotted rgba(74, 48, 25, 0.5)" }} />
        </div>
      </div>
    </div>
  );
}

/**
 * BACK SIDE OF A 74 x 74 mm SQUARE CARD:
 * Exact 1/5th slice of the 300x300 Copperplate Treasure-Map Jigsaw (zero Bible hints).
 */
function SilentWitnessJigsawBack({ item }: { item: PrintableJigsawCardItem }) {
  const trimTag = item.boxSymbol + "-S" + item.stationId + " (" + item.riddle.crossSlot.toUpperCase() + ")";
  return (
    <div className="clue-cut-cell" style={{ width: "74mm", height: "74mm" }}>
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-3.6mm",
          right: "1mm",
          fontSize: "5.2pt",
          fontFamily: "ui-monospace, monospace",
          color: "#78716c",
          userSelect: "none"
        }}
      >
        {trimTag}
      </span>
      <div
        className="w-full h-full overflow-hidden"
        style={{
          border: "0.25mm dashed rgba(107, 74, 43, 0.3)",
          boxSizing: "border-box"
        }}
      >
        <TreasureMapJigsawSvg
          boxKey={item.boxKey}
          slot={item.riddle.crossSlot}
          uidSuffix={item.uid}
        />
      </div>
    </div>
  );
}

/**
 * PRINTABLE SEALED VERDICT SHEET (2 per A4 sheet — zero arguments, 15-pt post-event evaluation).
 */
function SealedVerdictHalfSheet({ copyNum }: { copyNum: number }) {
  return (
    <div
      className="parchment-tone-0"
      style={{
        height: "136mm",
        border: "0.45mm dashed #5c3d22",
        boxSizing: "border-box",
        padding: "5mm 7mm",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        color: "#22150c",
        position: "relative"
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderBottom: "1px solid #5c3d22", paddingBottom: "2.2mm" }}>
        <div>
          <p className="clue-font-en" style={{ margin: 0, fontSize: "12pt", fontWeight: 800, letterSpacing: "0.08em" }}>
            STATION 6 · SEALED VERDICT SHEET
          </p>
          <p className="clue-font-ta" style={{ margin: "0.5mm 0 0 0", fontSize: "7.8pt", color: "#4a3019" }}>
            நிலையம் 6 · இறுதி விடைத்தாள் (பின்புறம் 5 அட்டைகளையும் இணைத்து பெட்டியில் போடவும்)
          </p>
        </div>
        <span style={{ fontSize: "7pt", fontFamily: "ui-monospace, monospace", color: "#6b4a2b" }}>
          COPY #{copyNum}
        </span>
      </div>

      {/* Team & Hidden Proof Seal Row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr 1.2fr", gap: "4mm", fontSize: "8.2pt", fontFamily: "system-ui, sans-serif" }}>
        <div>
          <strong>Team #:</strong> ________________
        </div>
        <div>
          <strong>Church:</strong> _________________________
        </div>
        <div style={{ border: "1px solid #8c2320", padding: "1.2mm 2.5mm", background: "rgba(255,255,255,0.65)" }}>
          <strong style={{ color: "#8c2320" }}>Box Proof Seal:</strong> __________
        </div>
      </div>

      {/* Question 1: Bible Story */}
      <div style={{ fontSize: "8.5pt", fontFamily: "system-ui, sans-serif" }}>
        <strong>1. Bible Story (வேதாகம சம்பவம்) [4 pts]:</strong>{" "}
        <span style={{ display: "inline-block", borderBottom: "0.8px solid #5c3d22", width: "110mm" }}>&nbsp;</span>
      </div>

      {/* Question 2: The 5 Silent Witnesses */}
      <div style={{ fontSize: "8pt", fontFamily: "system-ui, sans-serif", display: "flex", flexDirection: "column", gap: "1.6mm" }}>
        <strong>2. Unmask the 5 Silent Witnesses (5 அட்டைகளில் பேசும் சாட்சிகள் யார் / என்ன?) [5 pts]:</strong>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2mm 6mm" }}>
          <div>1) ________________________________________</div>
          <div>2) ________________________________________</div>
          <div>3) ________________________________________</div>
          <div>4) ________________________________________</div>
          <div style={{ gridColumn: "span 2" }}>5) __________________________________________________________________________________</div>
        </div>
      </div>

      {/* Question 3: Metanoia Turning Point */}
      <div style={{ fontSize: "8pt", fontFamily: "system-ui, sans-serif", display: "flex", flexDirection: "column", gap: "2mm" }}>
        <strong>3. The Metanoia Turning Point (மனமாற்றம் / பார்வை மாற்றம் என்ன?) [2 pts]:</strong>
        <div style={{ borderBottom: "0.8px solid #5c3d22", height: "5mm" }} />
        <div style={{ borderBottom: "0.8px solid #5c3d22", height: "5mm" }} />
      </div>

      {/* Footer Judges Rubric Box */}
      <div
        style={{
          borderTop: "1px dashed #6b4a2b",
          paddingTop: "2mm",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "7.3pt",
          fontFamily: "system-ui, sans-serif",
          color: "#4a3019"
        }}
      >
        <span>
          <strong>JUDGES ONLY:</strong> Box Seal (___/4) + Story (___/4) + Witnesses (___/5) + Metanoia (___/2)
        </span>
        <span style={{ border: "1px solid #22150c", padding: "1mm 3mm", fontWeight: 800, background: "#ffffff" }}>
          TOTAL: ____ / 15
        </span>
      </div>
    </div>
  );
}

export function SilentWitnessPrintables({
  subMode,
  boxFilter,
  stationFilter,
  copyMode,
  languageMode,
  duplexBacks
}: SilentWitnessPrintablesProps) {
  // 1. ORGANIZER PREVIEW OF ALL 3 ASSEMBLED 5-PIECE COPPERPLATE CROSS MAPS
  if (subMode === "preview") {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        <div className="bg-surface border border-border rounded-card p-4 shadow-soft text-xs space-y-1">
          <p className="font-bold text-sm">
            Assembled 5-Piece Copperplate Treasure Maps (Organizer Inspection View)
          </p>
          <p className="text-muted">
            Each map below is sliced into 5 straight-cut <strong>74×74 mm</strong> square card backs
            (Center + Top + Right + Bottom + Left). Notice zero floor-plan giveaways, zero colored
            ribbons, and zero Bible spoilers on the map backs—youth must physically assemble all 5
            cards and decode the etched architectural clues to locate their concealed Verdict Box.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {BOX_KEYS.map((bk) => {
            const box = SILENT_WITNESS_BOXES[bk];
            return (
              <div
                key={bk}
                className="bg-surface border border-border rounded-card p-4 shadow-soft flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span
                      className="inline-block px-2 py-0.5 rounded text-[11px] font-bold text-white"
                      style={{ backgroundColor: box.accentHex }}
                    >
                      Box {box.symbol} · {box.subStationCode} ({box.teamSplitCount} teams)
                    </span>
                    <h2 className="text-sm font-bold mt-1">{box.hidingSpotTitle}</h2>
                  </div>
                  <span className="font-mono text-xs font-bold text-muted">{box.proofSeal}</span>
                </div>

                <div className="w-full aspect-square rounded-card overflow-hidden border border-border bg-[#f5ead6]">
                  <TreasureMapJigsawSvg boxKey={bk} uidSuffix={"preview-" + bk} />
                </div>

                <div className="text-xs space-y-1.5 border-t border-border pt-2.5">
                  <p>
                    <strong>Encoded Visual Cues:</strong>{" "}
                    <span className="text-muted">{box.mapCueSummary}</span>
                  </p>
                  <p>
                    <strong>Riddle Story (Front):</strong>{" "}
                    <span className="font-semibold">
                      {box.storyTitle} ({box.scriptureRef})
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {CORE_STATIONS.map((s) => (
                      <span
                        key={s}
                        className="px-1.5 py-0.5 rounded bg-bg border border-border font-mono text-[10px]"
                      >
                        S{s}→{box.riddles[s].crossSlot}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. PRINTABLE 74x74 mm STRAIGHT-CUT JIGSAW CARDS (6 PER A4 SHEET + AUTO-MIRRORED BACKS)
  if (subMode === "cards") {
    const cards = buildPrintableJigsawCards({ boxFilter, stationFilter, copyMode });
    const pages = paginateCards(cards, 6); // 2 cols x 3 rows = 6 x (74x74 mm) per A4 sheet

    return (
      <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
        {pages.map((pageItems, pageIdx) => {
          const mirroredBacks = duplexBacks ? mirrorRowsForLongEdge(pageItems, 2) : [];
          return (
            <div key={"sw-pair-" + pageIdx}>
              {/* FRONT SHEET: Hard Bilingual Silent Witness Riddles */}
              <section
                className="a4-sheet"
                style={{
                  padding: "18mm 20mm",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center"
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, 74mm)",
                    gridAutoRows: "74mm",
                    columnGap: "16mm",
                    rowGap: "14mm",
                    justifyContent: "center"
                  }}
                >
                  {pageItems.map((item) => (
                    <SilentWitnessRiddleFront
                      key={"f-" + item.uid}
                      item={item}
                      languageMode={languageMode}
                    />
                  ))}
                </div>
              </section>

              {/* AUTO-MIRRORED BACK SHEET: 5-Piece Etched Copperplate Treasure Map */}
              {duplexBacks && (
                <section
                  className="a4-sheet"
                  style={{
                    padding: "18mm 20mm",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center"
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, 74mm)",
                      gridAutoRows: "74mm",
                      columnGap: "16mm",
                      rowGap: "14mm",
                      justifyContent: "center"
                    }}
                  >
                    {mirroredBacks.map((item, idx) =>
                      item ? (
                        <SilentWitnessJigsawBack key={"b-" + item.uid} item={item} />
                      ) : (
                        <div key={"empty-" + pageIdx + "-" + idx} style={{ width: "74mm", height: "74mm" }} />
                      )
                    )}
                  </div>
                </section>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // 3. PRINTABLE SEALED VERDICT SHEET (2 PER A4 — PRINT 10 SHEETS FOR 20 TEAMS)
  if (subMode === "verdict") {
    return (
      <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
        <section
          className="a4-sheet"
          style={{
            padding: "9mm 10mm",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "6mm"
          }}
        >
          <SealedVerdictHalfSheet copyNum={1} />
          <SealedVerdictHalfSheet copyNum={2} />
        </section>
      </div>
    );
  }

  // 4. JUDGES' MASTER ANSWER KEY + CUT-OUT HIDDEN BOX PROOF SEALS
  return (
    <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
      <section className="volunteer-key-sheet">
        <div
          style={{
            border: "1.5px solid #111111",
            padding: "8px 12px",
            marginBottom: "10px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
          }}
        >
          <div>
            <p style={{ margin: 0, fontSize: "8.5pt", fontWeight: 800, letterSpacing: "0.08em" }}>
              JUDGES&apos; MASTER ANSWER KEY — CONFIDENTIAL (NOT FOR PARTICIPANTS)
            </p>
            <h1 style={{ margin: "2px 0 0 0", fontSize: "13pt", fontWeight: 700 }}>
              Silent Witness Riddles &amp; 15-Point Post-Event Evaluation Key
            </h1>
          </div>
          <span style={{ fontSize: "8.5pt", fontWeight: 700 }}>7–7–6 Split (20 Teams)</span>
        </div>

        <p style={{ margin: "0 0 10px 0", fontSize: "8pt", lineHeight: 1.38 }}>
          <strong>Scoring Rubric (15 pts max):</strong> Hidden Box Proof Seal (<strong>4 pts</strong>) +
          Exact Bible Story (<strong>4 pts</strong>; 2 pts if character/book only) + 5 Silent Witnesses
          (<strong>1 pt each = 5 pts</strong>) + Metanoia Turning Point (<strong>2 pts</strong>). Ties
          broken by fastest Station 6 sealed drop time.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {BOX_KEYS.map((bk) => {
            const box = SILENT_WITNESS_BOXES[bk];
            return (
              <div
                key={bk}
                style={{
                  border: "1.2px solid #222222",
                  padding: "7px 9px",
                  breakInside: "avoid",
                  fontSize: "7.8pt",
                  lineHeight: 1.32
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "8.8pt", marginBottom: "3px" }}>
                  <span>
                    Box {box.symbol} ({box.subStationCode} · {box.teamSplitCount} Teams) — {box.storyTitle} ({box.scriptureRef})
                  </span>
                  <span style={{ fontFamily: "ui-monospace, monospace" }}>{box.proofSeal}</span>
                </div>
                <p style={{ margin: "0 0 3px 0" }}>
                  <strong>Concealed Box Spot:</strong> {box.hidingSpotTitle} — {box.hidingSpotDetail}
                </p>
                <p style={{ margin: "0 0 4px 0" }}>
                  <strong>Metanoia Turning Point:</strong> {box.metanoiaTurningPoint}
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 10px" }}>
                  {CORE_STATIONS.map((s) => (
                    <div key={s}>
                      <strong>S{s} ({box.riddles[s].crossSlot}):</strong> {box.riddles[s].witnessAnswer}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Cut-out Hidden Box Proof Seals to tape inside each Verdict Box lid */}
        <div style={{ marginTop: "12px", borderTop: "1.5px dashed #333", paddingTop: "8px" }}>
          <p style={{ margin: "0 0 6px 0", fontSize: "8pt", fontWeight: 700 }}>
            CUT-OUT HIDDEN BOX PROOF SEALS — Tape 1 slip INSIDE the lid of each concealed Verdict Box:
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
            {BOX_KEYS.map((bk) => {
              const box = SILENT_WITNESS_BOXES[bk];
              return (
                <div
                  key={"seal-" + bk}
                  style={{
                    border: "1.5px dashed #111",
                    padding: "8px",
                    textAlign: "center"
                  }}
                >
                  <p style={{ margin: 0, fontSize: "7pt", fontWeight: 700, textTransform: "uppercase" }}>
                    HIDDEN PROOF SEAL · {box.subStationCode}
                  </p>
                  <p style={{ margin: "4px 0", fontSize: "16pt", fontWeight: 900, fontFamily: "ui-monospace, monospace" }}>
                    {box.proofSeal}
                  </p>
                  <p style={{ margin: 0, fontSize: "6.8pt", color: "#444" }}>
                    Copy onto your Sealed Verdict Sheet
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
