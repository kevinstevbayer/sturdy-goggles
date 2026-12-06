"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Printer, Scissors, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { loadSession } from "@/lib/auth/session";
import { QUEST_TRACKS, type FinaleZone } from "@/lib/quests/catalog";

const STATION_NAMES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "S1 · Blow In",
  2: "S2 · Cup Line",
  3: "S3 · Leaking Pipe",
  4: "S4 · Half Pipe",
  5: "S5 · Heads Up (Biblical)"
};

type PrintMode = "clues" | "master";

export default function PrintCluesPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [mode, setMode] = useState<PrintMode>("clues");
  const [stationFilter, setStationFilter] = useState<"ALL" | 1 | 2 | 3 | 4 | 5>("ALL");
  const [zoneFilter, setZoneFilter] = useState<"ALL" | FinaleZone>("ALL");
  const [trackLimit, setTrackLimit] = useState<15 | 20>(15);

  useEffect(() => {
    const s = loadSession();
    if (!s || s.role !== "hub") {
      router.replace("/login");
      return;
    }
    setAuthorized(true);
  }, [router]);

  if (!authorized) return null;

  const activeTracks = QUEST_TRACKS.slice(0, trackLimit);
  const stationsToPrint: (1 | 2 | 3 | 4 | 5)[] =
    stationFilter === "ALL" ? [1, 2, 3, 4, 5] : [stationFilter];

  const filteredMasterTracks = activeTracks.filter(
    (tr) => zoneFilter === "ALL" || tr.zone === zoneFilter
  );

  return (
    <div className="min-h-[100dvh] bg-bg text-text p-4 print:p-0 print:bg-white">
      <style>{`@page { size: A4 portrait; margin: 10mm; }`}</style>

      {/* Non-printing toolbar */}
      <div className="print:hidden max-w-5xl mx-auto mb-6 bg-surface border border-border rounded-card p-4 shadow-soft space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="h-9 px-3 rounded-card border border-border bg-bg text-xs font-medium"
            >
              Back
            </button>
            <BrandMark size="md" />
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-card bg-accent text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Print current view</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border text-xs">
          {/* View mode switcher */}
          <div className="inline-flex rounded-card border border-border bg-bg p-0.5">
            <button
              type="button"
              onClick={() => setMode("clues")}
              className={
                "px-3 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1.5 " +
                (mode === "clues" ? "bg-accent text-white" : "text-muted")
              }
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Cut-Out Clue Cards (S1–S5)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("master")}
              className={
                "px-3 py-1.5 rounded-[8px] font-semibold inline-flex items-center gap-1.5 " +
                (mode === "master" ? "bg-accent text-white" : "text-muted")
              }
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Station 6 Master Sheet</span>
            </button>
          </div>

          {/* Track count */}
          <select
            value={trackLimit}
            onChange={(e) => setTrackLimit(Number(e.target.value) as 15 | 20)}
            aria-label="Number of tracks"
            className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
          >
            <option value={15}>Tracks 1–15 (15 Teams)</option>
            <option value={20}>Tracks 1–20 (20 Teams)</option>
          </select>

          {mode === "clues" ? (
            <select
              value={String(stationFilter)}
              onChange={(e) =>
                setStationFilter(
                  e.target.value === "ALL" ? "ALL" : (Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                )
              }
              aria-label="Filter by station"
              className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
            >
              <option value="ALL">All Stations (S1–S5)</option>
              {([1, 2, 3, 4, 5] as const).map((id) => (
                <option key={id} value={String(id)}>
                  {STATION_NAMES[id]}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as "ALL" | FinaleZone)}
              aria-label="Filter by finale zone"
              className="h-9 px-2.5 rounded-card border border-border bg-bg font-medium"
            >
              <option value="ALL">All Finale Zones (A, B, C)</option>
              <option value="Zone A">Zone A only</option>
              <option value="Zone B">Zone B only</option>
              <option value="Zone C">Zone C only</option>
            </select>
          )}
        </div>
      </div>

      {/* PRINT MODE 1: CUT-OUT CLUE CARDS GROUPED BY STATION */}
      {mode === "clues" && (
        <div className="max-w-5xl mx-auto space-y-8 print:space-y-0">
          {stationsToPrint.map((stId) => (
            <section key={stId} className="break-after-page space-y-3">
              <div className="flex items-center justify-between border-b-2 border-border pb-2 print:border-black">
                <h1 className="text-base font-bold">
                  {STATION_NAMES[stId]} — Cut-Out Clue Envelopes (Tracks 1–{trackLimit})
                </h1>
                <span className="text-xs text-muted print:text-black">
                  Hand envelope matching Team&apos;s Track #
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {activeTracks.map((track) => (
                  <div
                    key={track.id + "-" + stId}
                    className="border-2 border-dashed border-border rounded-card p-3.5 bg-surface print:bg-white print:border-black break-inside-avoid space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold uppercase tracking-wide">
                        Envelope #{track.id}-S{stId}
                      </span>
                      <span className="font-mono font-semibold text-muted print:text-black">
                        Track #{track.id}
                      </span>
                    </div>
                    <p className="text-sm leading-snug font-medium">{track.clues[stId]}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* PRINT MODE 2: STATION 6 SECRET FINALE MASTER ANSWER & PROP SHEET */}
      {mode === "master" && (
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="border-b-2 border-border pb-2 print:border-black flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold">
                Station 6 (Secret Finale) — Master Answer &amp; Task Sheet
              </h1>
              <p className="text-xs text-muted print:text-black">
                Shared Prop Kit: Paper cups (12), balloons (2), water bottle, index cards &amp; markers,
                phone flashlight, ping-pong balls/pebbles (5), tape line, Bible.
              </p>
            </div>
            <span className="text-xs font-bold uppercase px-2.5 py-1 rounded border border-border print:border-black">
              {zoneFilter}
            </span>
          </div>

          <div className="space-y-2.5">
            {filteredMasterTracks.map((track) => (
              <div
                key={track.id}
                className="border border-border rounded-card p-3 bg-surface print:bg-white print:border-black break-inside-avoid space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm">
                    Track #{track.id} · {track.story} ({track.reference})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-bg border border-border font-semibold print:border-black">
                      {track.zone}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-accent/15 text-accent font-mono font-bold print:text-black print:bg-white print:border print:border-black">
                      {track.unlock_code}
                    </span>
                  </div>
                </div>
                <p className="text-sm leading-snug">
                  <strong>Finale Task:</strong> {track.finale_task}
                </p>
                <div className="flex flex-wrap gap-3 text-[11px] text-muted print:text-black pt-1">
                  {track.finale_checklist.map((item) => (
                    <span key={item}>[ ] {item}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
