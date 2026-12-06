"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, ClipboardCheck, Info, Layers, MapPin, Printer, Scissors, ShieldCheck } from "lucide-react";
import {
  ParchmentClueCard,
  type ClueLanguageMode
} from "@/components/print/ParchmentClueCard";
import { ParchmentCardBack } from "@/components/print/ParchmentCardBack";
import { VolunteerKeySheet } from "@/components/print/VolunteerKeySheet";
import { ZonePrintables, type ZonePrintSubMode } from "@/components/print/ZonePrintables";
import { HeadsUpPrintables } from "@/components/print/HeadsUpPrintables";
import type { HeadsUpDifficulty } from "@/lib/quests/headsUpDeck";
import { loadSession } from "@/lib/auth/session";
import {
  computeSheetLayout,
  mirrorPageForDuplexLongEdge,
  paginateItems,
  stationPrintConfig,
  type CoreStationId
} from "@/lib/print/stationPrintConfig";
import { QUEST_TRACKS, type FinaleZone } from "@/lib/quests/catalog";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { TeamRow } from "@/lib/types/domain";
import "./print-clues.css";

type PrintViewMode = "cards" | "key" | "cards_and_key" | "zones" | "headsup" | "master";
type TrackBatchKey = "1-5" | "6-10" | "11-15" | "16-20" | "1-15" | "1-20";

const TRACK_BATCH_RANGES: Record<TrackBatchKey, { start: number; end: number; label: string }> = {
  "1-5": { start: 1, end: 5, label: "Tracks 1–5 (Batch 1 · Fast Print)" },
  "6-10": { start: 6, end: 10, label: "Tracks 6–10 (Batch 2 · Fast Print)" },
  "11-15": { start: 11, end: 15, label: "Tracks 11–15 (Batch 3 · Fast Print)" },
  "16-20": { start: 16, end: 20, label: "Tracks 16–20 (Batch 4 · Fast Print)" },
  "1-15": { start: 1, end: 15, label: "All Tracks 1–15 (15 Teams)" },
  "1-20": { start: 1, end: 20, label: "All Tracks 1–20 (20 Teams)" }
};

export default function PrintCluesPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [teams, setTeams] = useState<TeamRow[]>([]);

  const [mode, setMode] = useState<PrintViewMode>("cards_and_key");
  const [stationFilter, setStationFilter] = useState<"ALL" | CoreStationId>(1);
  const [zoneFilter, setZoneFilter] = useState<"ALL" | FinaleZone>("ALL");
  const [zoneSubMode, setZoneSubMode] = useState<ZonePrintSubMode>("both");
  const [trackBatch, setTrackBatch] = useState<TrackBatchKey>("1-5");
  const [languageMode, setLanguageMode] = useState<ClueLanguageMode>("both");
  const [duplexBacks, setDuplexBacks] = useState(true);
  const [headsUpDifficulty, setHeadsUpDifficulty] = useState<"ALL" | HeadsUpDifficulty>("ALL");
  const [showHeadsUpHints, setShowHeadsUpHints] = useState(true);
  const [showPrintHelp, setShowPrintHelp] = useState(true);

  useEffect(() => {
    const s = loadSession();
    if (!s || s.role !== "hub") {
      router.replace("/login");
      return;
    }
    setAuthorized(true);

    const supabase = getSupabaseClient(s);
    void supabase
      .from("teams")
      .select("*")
      .order("number", { ascending: true })
      .then(({ data }) => {
        if (data) setTeams(data as TeamRow[]);
      });
  }, [router]);

  if (!authorized) return null;

  const batchRange = TRACK_BATCH_RANGES[trackBatch];
  const activeTracks = QUEST_TRACKS.slice(batchRange.start - 1, batchRange.end);
  const stationsToPrint: CoreStationId[] =
    stationFilter === "ALL" ? [1, 2, 3, 4, 5] : [stationFilter];

  const filteredMasterTracks = activeTracks.filter(
    (tr) => zoneFilter === "ALL" || tr.zone === zoneFilter
  );

  const selectedSpec = stationFilter === "ALL" ? null : stationPrintConfig[stationFilter];
  const selectedLayout = selectedSpec ? computeSheetLayout(selectedSpec) : null;
  const isClueMode = mode === "cards" || mode === "key" || mode === "cards_and_key";

  return (
    <div className="print-clues-root min-h-[100dvh] bg-bg text-text p-4">
      {/* SCREEN-ONLY CONTROLS (hidden completely on print) */}
      <div className="no-print max-w-5xl mx-auto mb-6 bg-surface border border-border rounded-card p-4 shadow-soft space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="h-9 px-3 rounded-card border border-border bg-bg text-xs font-medium"
            >
              Back
            </button>
            <div>
              <h1 className="text-sm font-bold">Parchment Clue Printables, Zone Signs &amp; Keys</h1>
              <p className="text-xs text-muted">
                Zero track/station tags on clue faces · Bilingual EN + தமிழ் · A4 auto-reflow
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPrintHelp((v) => !v)}
              className="h-10 px-3 rounded-card border border-border bg-bg text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Info className="w-4 h-4" />
              <span>How to print</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-10 px-4 rounded-card bg-accent text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>

        {/* Mode + Station + Track + Language controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border text-xs">
          <div className="inline-flex flex-wrap rounded-card border border-border bg-bg p-0.5">
            <button
              type="button"
              onClick={() => setMode("cards_and_key")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "cards_and_key" ? "bg-accent text-white" : "text-muted")
              }
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cards + Key</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("cards")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "cards" ? "bg-accent text-white" : "text-muted")
              }
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Clue Cards Only</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("key")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "key" ? "bg-accent text-white" : "text-muted")
              }
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Volunteer Key</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("zones")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "zones" ? "bg-accent text-white" : "text-muted")
              }
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Zone Signs &amp; Tokens</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("headsup")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "headsup" ? "bg-accent text-white" : "text-muted")
              }
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Heads Up Deck (48)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("master")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (mode === "master" ? "bg-accent text-white" : "text-muted")
              }
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>S6 Master Sheet</span>
            </button>
          </div>

          <select
              value={trackBatch}
              onChange={(e) => setTrackBatch(e.target.value as TrackBatchKey)}
              aria-label="Track batch"
              className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
            >
              {(Object.keys(TRACK_BATCH_RANGES) as TrackBatchKey[]).map((key) => (
                <option key={key} value={key}>
                  {TRACK_BATCH_RANGES[key].label}
                </option>
              ))}
            </select>

          {isClueMode ? (
            <>
              <select
                value={String(stationFilter)}
                onChange={(e) =>
                  setStationFilter(
                    e.target.value === "ALL"
                      ? "ALL"
                      : (Number(e.target.value) as CoreStationId)
                  )
                }
                aria-label="Select station"
                className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
              >
                <option value="ALL">Print All Stations (S1–S5)</option>
                {([1, 2, 3, 4, 5] as CoreStationId[]).map((id) => {
                  const cfg = stationPrintConfig[id];
                  return (
                    <option key={id} value={String(id)}>
                      S{id} · {cfg.stationName} ({cfg.cardWidthMm}×{cfg.cardHeightMm}mm · {cfg.foldStyle})
                    </option>
                  );
                })}
              </select>

              <select
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as ClueLanguageMode)}
                aria-label="Clue language"
                className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
              >
                <option value="both">Bilingual (EN + தமிழ்)</option>
                <option value="en">English only</option>
                <option value="ta">தமிழ் only</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-card border border-border bg-bg cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={duplexBacks}
                  onChange={(e) => setDuplexBacks(e.target.checked)}
                />
                <span>Double-sided backs (Flip on long edge)</span>
              </label>
            </>
          ) : (
            <>
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value as "ALL" | FinaleZone)}
                aria-label="Filter by finale zone"
                className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
              >
                <option value="ALL">All Finale Zones (A, B, C)</option>
                <option value="Zone A">Zone A — High Ground</option>
                <option value="Zone B">Zone B — Outer Wall</option>
                <option value="Zone C">Zone C — Inner Room</option>
              </select>

              {mode === "zones" && (
                <select
                  value={zoneSubMode}
                  onChange={(e) => setZoneSubMode(e.target.value as ZonePrintSubMode)}
                  aria-label="Zone printable type"
                  className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
                >
                  <option value="both">Zone Signs + Box Tokens</option>
                  <option value="signs">Zone Signs Only (A4 Posters)</option>
                  <option value="tokens">Box Verification Slips Only</option>
                </select>
              )}
            </>
          )}
        </div>

        {/* Active station physical dimension readout */}
        {isClueMode && selectedSpec && selectedLayout && (
          <div className="text-xs text-muted bg-bg border border-border rounded-card px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>S{selectedSpec.stationId} ({selectedSpec.stationName}):</strong>{" "}
              {selectedSpec.formatNote}
            </span>
            <span className="font-mono">
              {selectedSpec.cardWidthMm}×{selectedSpec.cardHeightMm}mm · {selectedLayout.cols}×
              {selectedLayout.rows} ({selectedLayout.cardsPerPage}/page ·{" "}
              {Math.ceil(activeTracks.length / selectedLayout.cardsPerPage)} sheet(s))
            </span>
          </div>
        )}

        {/* Concise How to Print note */}
        {showPrintHelp && (
          <div className="text-xs bg-accent/10 border border-accent/30 rounded-card p-3 space-y-1">
            <p className="font-semibold text-accent">How to Print (Chrome / Edge)</p>
            <p className="text-text">
              Paper size: <strong>A4</strong> · Scale: <strong>100%</strong> · Margins:{" "}
              <strong>None (or Default)</strong> · Options: <strong>Background graphics ON</strong>,{" "}
              <strong>Headers and footers OFF</strong>. Choose <strong>Save as PDF</strong> first to
              inspect alignment before printing on white or ivory paper.
            </p>
          </div>
        )}
      </div>

      {/* PRINTABLE A4 SHEETS: PARTICIPANT CLUE CARDS & VOLUNTEER KEYS */}
      {isClueMode && (
        <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
          {stationsToPrint.map((stId) => {
            const spec = stationPrintConfig[stId];
            const layout = computeSheetLayout(spec);
            const pages = paginateItems(activeTracks, layout.cardsPerPage);

            return (
              <div key={"station-bundle-" + stId}>
                {(mode === "cards" || mode === "cards_and_key") &&
                  pages.map((pageTracks, pageIdx) => {
                    const mirroredBackTracks = duplexBacks
                      ? mirrorPageForDuplexLongEdge(pageTracks, layout.cols)
                      : [];

                    return (
                      <div key={"sheet-pair-" + stId + "-" + pageIdx}>
                        {/* FRONT SHEET (Clue Inside) */}
                        <section
                          className="a4-sheet"
                          style={{
                            paddingTop: spec.pageMarginMm + "mm",
                            paddingBottom: spec.pageMarginMm + "mm",
                            paddingLeft: spec.pageMarginMm + "mm",
                            paddingRight: spec.pageMarginMm + "mm"
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(" + layout.cols + ", " + spec.cardWidthMm + "mm)",
                              gridAutoRows: spec.cardHeightMm + "mm",
                              columnGap: spec.gapMm + "mm",
                              rowGap: spec.gapMm + "mm",
                              justifyContent: "center"
                            }}
                          >
                            {pageTracks.map((track) => (
                              <ParchmentClueCard
                                key={track.id + "-" + stId}
                                track={track}
                                spec={spec}
                                languageMode={languageMode}
                                duplexMode={duplexBacks}
                              />
                            ))}
                          </div>
                        </section>

                        {/* AUTO-MIRRORED BACK SHEET (Parchment Outside + Fold-Oriented Wax Seal) */}
                        {duplexBacks && (
                          <section
                            className="a4-sheet"
                            style={{
                              paddingTop: spec.pageMarginMm + "mm",
                              paddingBottom: spec.pageMarginMm + "mm",
                              paddingLeft: spec.pageMarginMm + "mm",
                              paddingRight: spec.pageMarginMm + "mm"
                            }}
                          >
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns:
                                  "repeat(" + layout.cols + ", " + spec.cardWidthMm + "mm)",
                                gridAutoRows: spec.cardHeightMm + "mm",
                                columnGap: spec.gapMm + "mm",
                                rowGap: spec.gapMm + "mm",
                                justifyContent: "center"
                              }}
                            >
                              {mirroredBackTracks.map((track, slotIdx) =>
                                track ? (
                                  <ParchmentCardBack
                                    key={"back-" + track.id + "-" + stId}
                                    track={track}
                                    spec={spec}
                                  />
                                ) : (
                                  <div
                                    key={"empty-back-" + pageIdx + "-" + slotIdx}
                                    style={{
                                      width: spec.cardWidthMm + "mm",
                                      height: spec.cardHeightMm + "mm"
                                    }}
                                  />
                                )
                              )}
                            </div>
                          </section>
                        )}
                      </div>
                    );
                  })}

                {(mode === "key" || mode === "cards_and_key") && (
                  <VolunteerKeySheet spec={spec} tracks={activeTracks} teams={teams} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* STATION 5 HEADS UP BIBLICAL CARD DECK (48 CARDS) */}
      {mode === "headsup" && (
        <HeadsUpPrintables
          difficultyFilter={headsUpDifficulty}
          languageMode={languageMode}
          showHints={showHeadsUpHints}
        />
      )}

      {/* ZONE SIGNS & UNLOCK-CODE BOX TOKENS */}
      {mode === "zones" && (
        <ZonePrintables
          tracks={activeTracks}
          zoneFilter={zoneFilter}
          subMode={zoneSubMode}
        />
      )}

      {/* STATION 6 MASTER ANSWER & PROP SHEET */}
      {mode === "master" && (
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
              <p style={{ margin: 0, fontSize: "9pt", fontWeight: 800, letterSpacing: "0.08em" }}>
                VOLUNTEER MASTER SHEET — NOT FOR PARTICIPANTS
              </p>
              <h1 style={{ margin: "2px 0 0 0", fontSize: "13pt", fontWeight: 700 }}>
                Station 6 (Secret Finale) — Answer &amp; Task Sheet
              </h1>
            </div>
            <span style={{ fontSize: "9pt", fontWeight: 700 }}>{zoneFilter}</span>
          </div>

          <p style={{ margin: "0 0 10px 0", fontSize: "8.5pt", color: "#222222" }}>
            <strong>Shared Prop Kit:</strong> Paper cups (12), balloons (2), water bottle, index
            cards &amp; markers, phone flashlight, ping-pong balls/pebbles (5), tape line.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {filteredMasterTracks.map((track) => (
              <div
                key={track.id}
                style={{
                  border: "1px solid #333333",
                  padding: "6px 8px",
                  breakInside: "avoid",
                  pageBreakInside: "avoid",
                  fontSize: "8.2pt"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                  <span>
                    Track #{track.id} · {track.story} ({track.reference})
                  </span>
                  <span style={{ fontFamily: "ui-monospace, monospace" }}>
                    {track.zone} · {track.unlock_code}
                  </span>
                </div>
                <p style={{ margin: "3px 0" }}>
                  <strong>Task:</strong> {track.finale_task}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", fontSize: "7.5pt", color: "#333" }}>
                  {track.finale_checklist.map((item) => (
                    <span key={item}>[ ] {item}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
