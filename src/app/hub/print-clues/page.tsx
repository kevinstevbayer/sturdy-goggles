"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Compass,
  FileText,
  Info,
  Layers,
  Printer,
  Scissors,
  ShieldCheck
} from "lucide-react";
import { HeadsUpPrintables } from "@/components/print/HeadsUpPrintables";
import type { ClueLanguageMode } from "@/components/print/ParchmentClueCard";
import {
  SilentWitnessPrintables,
  type SilentWitnessSubMode
} from "@/components/print/SilentWitnessPrintables";
import { loadSession } from "@/lib/auth/session";
import type { HeadsUpDifficulty } from "@/lib/quests/headsUpDeck";
import type { BoxKey, CoreStationNum } from "@/lib/quests/silentWitness";
import "./print-clues.css";

type PrintTab = SilentWitnessSubMode | "headsup";

export default function PrintCluesPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  const [tab, setTab] = useState<PrintTab>("preview");
  const [swBoxFilter, setSwBoxFilter] = useState<"ALL" | BoxKey>("ALL");
  const [swStationFilter, setSwStationFilter] = useState<"ALL" | CoreStationNum>("ALL");
  const [swCopyMode, setSwCopyMode] = useState<"sample_1" | "full_776">("sample_1");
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
  }, [router]);

  if (!authorized) return null;

  return (
    <div className="print-clues-root min-h-[100dvh] bg-[var(--surface)] text-[var(--text)] p-4">
      {/* SCREEN-ONLY TOOLBAR (hidden completely on print) */}
      <div className="no-print max-w-5xl mx-auto mb-6 glass-card p-4  space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="h-9 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-medium"
            >
              Back
            </button>
            <div>
              <h1 className="text-sm font-bold">
                Silent Witness Clues &amp; 5-Piece Etched Jigsaw Printables
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                3 Concealed Sub-Stations (α, β, γ · 7–7–6 Split) · Bilingual EN + தமிழ் · Straight-Cut 74×74 mm
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPrintHelp((v) => !v)}
              className="h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Info className="w-4 h-4" />
              <span>How to print</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-10 px-4 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--rim-subtle)] text-xs">
          <div className="inline-flex flex-wrap rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (tab === "preview" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text-muted)]")
              }
            >
              <Compass className="w-3.5 h-3.5" />
              <span>3 Cross Maps Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("cards")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (tab === "cards" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text-muted)]")
              }
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Jigsaw Cards (Front + Back)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("verdict")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (tab === "verdict" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text-muted)]")
              }
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Sealed Verdict Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("judges_key")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (tab === "judges_key" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text-muted)]")
              }
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Judges&apos; Key &amp; Box Seals</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("headsup")}
              className={
                "px-2.5 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1 " +
                (tab === "headsup" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text-muted)]")
              }
            >
              <Layers className="w-3.5 h-3.5" />
              <span>S5 Heads Up Deck (48)</span>
            </button>
          </div>

          {/* Filter controls for Jigsaw Cards */}
          {tab === "cards" && (
            <>
              <select
                value={swBoxFilter}
                onChange={(e) => setSwBoxFilter(e.target.value as "ALL" | BoxKey)}
                aria-label="Select Box"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="ALL">All 3 Boxes (α, β, γ)</option>
                <option value="alpha">Box α — 6A Back Building Stairs (7 sets)</option>
                <option value="beta">Box β — 6B Sunday School (7 sets)</option>
                <option value="gamma">Box γ — 6C Right-Side Gap (6 sets)</option>
              </select>

              <select
                value={String(swStationFilter)}
                onChange={(e) =>
                  setSwStationFilter(
                    e.target.value === "ALL" ? "ALL" : (Number(e.target.value) as CoreStationNum)
                  )
                }
                aria-label="Select Station"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="ALL">All Stations (S1–S5)</option>
                {([1, 2, 3, 4, 5] as CoreStationNum[]).map((id) => (
                  <option key={id} value={String(id)}>
                    Station {id} only
                  </option>
                ))}
              </select>

              <select
                value={swCopyMode}
                onChange={(e) => setSwCopyMode(e.target.value as "sample_1" | "full_776")}
                aria-label="Copy count"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="sample_1">Test Print (1 Set = 15 cards)</option>
                <option value="full_776">Full Event (7–7–6 Split = 100 cards)</option>
              </select>

              <select
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as ClueLanguageMode)}
                aria-label="Riddle language"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="both">Bilingual (EN + தமிழ்)</option>
                <option value="en">English only</option>
                <option value="ta">தமிழ் only</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={duplexBacks}
                  onChange={(e) => setDuplexBacks(e.target.checked)}
                />
                <span>Double-sided map backs (Flip on long edge)</span>
              </label>
            </>
          )}

          {/* Filter controls for Station 5 Heads Up Deck */}
          {tab === "headsup" && (
            <>
              <select
                value={headsUpDifficulty}
                onChange={(e) => setHeadsUpDifficulty(e.target.value as "ALL" | HeadsUpDifficulty)}
                aria-label="Heads Up difficulty"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="ALL">All 48 Cards (6 A4 sheets)</option>
                <option value="easy">Easy Only — 24 Cards (3 A4 sheets)</option>
                <option value="medium">Medium Only — 24 Cards (3 A4 sheets)</option>
              </select>

              <select
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as ClueLanguageMode)}
                aria-label="Card language"
                className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] font-medium"
              >
                <option value="both">Bilingual (EN + தமிழ்)</option>
                <option value="en">English only</option>
                <option value="ta">தமிழ் only</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={showHeadsUpHints}
                  onChange={(e) => setShowHeadsUpHints(e.target.checked)}
                />
                <span>Show acting hints</span>
              </label>
            </>
          )}
        </div>

        {/* How to Print note */}
        {showPrintHelp && (
          <div className="text-xs bg-[var(--accent-soft)] border border-[var(--accent)]/30 rounded-[24px] p-3 space-y-1">
            <p className="font-semibold text-[var(--accent)]">How to Print (Chrome / Edge)</p>
            <p className="text-[var(--text)]">
              Paper size: <strong>A4</strong> · Scale: <strong>100%</strong> · Margins:{" "}
              <strong>None</strong> · <strong>Background graphics ON</strong> ·{" "}
              <strong>Headers &amp; footers OFF</strong>. For Jigsaw Cards, enable{" "}
              <strong>Two-sided → Flip on long edge</strong> so each etched map piece aligns behind
              its Silent Witness riddle.
            </p>
          </div>
        )}
      </div>

      {/* MAIN CONTENT */}
      {tab === "headsup" ? (
        <HeadsUpPrintables
          difficultyFilter={headsUpDifficulty}
          languageMode={languageMode}
          showHints={showHeadsUpHints}
        />
      ) : (
        <SilentWitnessPrintables
          subMode={tab}
          boxFilter={swBoxFilter}
          stationFilter={swStationFilter}
          copyMode={swCopyMode}
          languageMode={languageMode}
          duplexBacks={duplexBacks}
        />
      )}
    </div>
  );
}
