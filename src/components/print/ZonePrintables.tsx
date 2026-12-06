"use client";

import type { FinaleZone, QuestTrack } from "@/lib/quests/catalog";

export type ZonePrintSubMode = "both" | "signs" | "tokens";

interface ZoneMeta {
  zone: FinaleZone;
  titleEn: string;
  landmarkEn: string;
  landmarkTa: string;
  accentHex: string;
  ribbonHint: string;
}

const ZONE_META: Record<FinaleZone, ZoneMeta> = {
  "Zone A": {
    zone: "Zone A",
    titleEn: "ZONE A",
    landmarkEn: "HIGH GROUND",
    landmarkTa: "மேல் தளம்",
    accentHex: "#8c2f27",
    ribbonHint: "Upstairs / Balcony / Raised Porch"
  },
  "Zone B": {
    zone: "Zone B",
    titleEn: "ZONE B",
    landmarkEn: "OUTER WALL",
    landmarkTa: "வெளி மதில்",
    accentHex: "#24527a",
    ribbonHint: "Back / Side Compound Wall"
  },
  "Zone C": {
    zone: "Zone C",
    titleEn: "ZONE C",
    landmarkEn: "INNER ROOM",
    landmarkTa: "உள் அறை",
    accentHex: "#8a5a19",
    ribbonHint: "Side Classroom / Prayer Room / Veranda"
  }
};

function ZoneEmblem({ zone }: { zone: FinaleZone }) {
  const common = {
    width: 92,
    height: 92,
    viewBox: "0 0 64 64",
    fill: "none",
    stroke: "#4a3019",
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true
  };

  if (zone === "Zone A") {
    // High Ground: Mountain peak + compass star
    return (
      <svg {...common}>
        <path d="M8 50L26 20l10 15 6-9 14 24H8Z" />
        <path d="M21 29l5 4 5-4" />
        <path d="M44 10l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" fill="#8c2f27" fillOpacity="0.25" stroke="#8c2f27" />
      </svg>
    );
  }

  if (zone === "Zone B") {
    // Outer Wall: Fortified stone wall + open path
    return (
      <svg {...common}>
        <rect x="8" y="18" width="48" height="30" rx="2" />
        <path d="M8 28h48M8 38h48M22 18v10M42 18v10M32 28v10M18 38v10M46 38v10" />
        <path d="M12 18v-5h8v5M28 18v-5h8v5M44 18v-5h8v5" />
      </svg>
    );
  }

  // Zone C: Inner Room — Arched doorway + glowing lantern
  return (
    <svg {...common}>
      <path d="M14 52V28a18 18 0 0 1 36 0v24H14Z" />
      <path d="M10 52h44" />
      <path d="M32 20c3 4 5 7 5 10.5a5 5 0 0 1-10 0c0-3.5 2-6.5 5-10.5Z" fill="#8a5a19" fillOpacity="0.22" stroke="#8a5a19" />
      <path d="M26 39h12l-2 7H28l-2-7Z" />
    </svg>
  );
}

function NeutralSealMini({ color }: { color: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="14" fill={color} fillOpacity="0.85" stroke="#3b2413" strokeWidth="1.2" />
      <circle cx="18" cy="18" r="9.5" stroke="#f5e6cc" strokeOpacity="0.7" strokeWidth="1" />
      <path d="M18 12l1.4 4.2L23.5 18l-4.1 1.8L18 24l-1.4-4.2L12.5 18l4.1-1.8L18 12Z" fill="#f5e6cc" />
    </svg>
  );
}

interface ZonePrintablesProps {
  tracks: QuestTrack[];
  zoneFilter: "ALL" | FinaleZone;
  subMode: ZonePrintSubMode;
}

export function ZonePrintables({ tracks, zoneFilter, subMode }: ZonePrintablesProps) {
  const zonesToRender: FinaleZone[] =
    zoneFilter === "ALL" ? ["Zone A", "Zone B", "Zone C"] : [zoneFilter];

  return (
    <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
      {/* PART 1: FULL-PAGE A4 PARCHMENT ZONE SIGNS */}
      {(subMode === "both" || subMode === "signs") &&
        zonesToRender.map((z) => {
          const meta = ZONE_META[z];
          return (
            <section
              key={"zone-sign-" + z}
              className="a4-sheet parchment-tone-0"
              style={{
                padding: "14mm",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                alignItems: "center",
                textAlign: "center"
              }}
            >
              {/* Decorative double-frame border */}
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  flex: 1,
                  border: "2.2px solid #5c3d22",
                  padding: "4mm",
                  boxSizing: "border-box",
                  display: "flex"
                }}
              >
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    flex: 1,
                    border: "1px dashed rgba(92, 61, 34, 0.55)",
                    padding: "14mm 12mm",
                    boxSizing: "border-box",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }}
                >
                  {/* Top dotted trail + X */}
                  <div style={{ display: "flex", alignItems: "center", gap: "8mm" }}>
                    <span style={{ width: "30mm", borderBottom: "1.5px dotted #6b4a2b" }} />
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 5l14 14M19 5L5 19"
                        stroke={meta.accentHex}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span style={{ width: "30mm", borderBottom: "1.5px dotted #6b4a2b" }} />
                  </div>

                  {/* Center Zone Title */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "7mm"
                    }}
                  >
                    <ZoneEmblem zone={z} />

                    <div>
                      <p
                        className="clue-font-en"
                        style={{
                          margin: 0,
                          fontSize: "54pt",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: meta.accentHex,
                          lineHeight: 1.05
                        }}
                      >
                        {meta.titleEn}
                      </p>
                      <div
                        style={{
                          width: "60mm",
                          height: "1.5px",
                          background: "#6b4a2b",
                          opacity: 0.5,
                          margin: "6mm auto"
                        }}
                      />
                      <p
                        className="clue-font-en"
                        style={{
                          margin: 0,
                          fontSize: "26pt",
                          fontWeight: 700,
                          letterSpacing: "0.14em",
                          color: "#2b190c"
                        }}
                      >
                        {meta.landmarkEn}
                      </p>
                      <p
                        className="clue-font-ta"
                        style={{
                          margin: "4mm 0 0 0",
                          fontSize: "22pt",
                          fontWeight: 700,
                          color: "#3b2413"
                        }}
                      >
                        {meta.landmarkTa}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Bilingual Box Instruction */}
                  <div
                    style={{
                      borderTop: "1px solid rgba(107, 74, 43, 0.35)",
                      paddingTop: "6mm",
                      maxWidth: "145mm",
                      display: "flex",
                      flexDirection: "column",
                      gap: "3mm"
                    }}
                  >
                    <p
                      className="clue-font-en"
                      style={{
                        margin: 0,
                        fontSize: "13pt",
                        fontWeight: 600,
                        color: "#2b190c",
                        lineHeight: 1.4
                      }}
                    >
                      Take ONLY the slip matching your Unlock Code from the box here, then sprint to
                      the Station 6 Finale Table!
                    </p>
                    <p
                      className="clue-font-ta"
                      style={{
                        margin: 0,
                        fontSize: "11.5pt",
                        fontWeight: 600,
                        color: "#3b2413",
                        lineHeight: 1.45
                      }}
                    >
                      இங்குள்ள பெட்டியில் உங்கள் குறியீட்டுடன் பொருந்தும் சீட்டை மட்டும் எடுத்துக்கொண்டு
                      நிலையம் 6 இறுதி மேசைக்கு விரைந்து செல்லுங்கள்!
                    </p>
                  </div>
                </div>
              </div>
            </section>
          );
        })}

      {/* PART 2: CUT-OUT UNLOCK-CODE BOX VERIFICATION SLIPS (1 SHEET PER ZONE) */}
      {(subMode === "both" || subMode === "tokens") &&
        zonesToRender.map((z) => {
          const meta = ZONE_META[z];
          const zoneTracks = tracks.filter((tr) => tr.zone === z);

          return (
            <section
              key={"zone-tokens-" + z}
              className="a4-sheet"
              style={{
                padding: "10mm 10mm",
                display: "flex",
                flexDirection: "column",
                gap: "5mm"
              }}
            >
              {/* Organizer sorting header (cut off before placing slips in the box) */}
              <div
                style={{
                  borderBottom: "1.2px solid #222",
                  paddingBottom: "3mm",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  fontFamily: "system-ui, sans-serif"
                }}
              >
                <div>
                  <strong style={{ fontSize: "11pt" }}>
                    {meta.titleEn} ({meta.landmarkEn}) — Box Verification Slips
                  </strong>
                  <span style={{ fontSize: "8.5pt", color: "#555", marginLeft: "8px" }}>
                    Cut along dashed lines &amp; drop all {zoneTracks.length} slips into the{" "}
                    {meta.titleEn} box ({meta.ribbonHint})
                  </span>
                </div>
                <span style={{ fontSize: "8.5pt", fontWeight: 700 }}>{zoneTracks.length} slips</span>
              </div>

              {/* 2-column grid of cut-out verification tokens */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 90mm)",
                  gridAutoRows: "56mm",
                  columnGap: "6mm",
                  rowGap: "6mm",
                  justifyContent: "center"
                }}
              >
                {zoneTracks.map((tr) => {
                  const trimTag = "T" + String(tr.id).padStart(2, "0");
                  return (
                    <div
                      key={"token-" + tr.id}
                      className="clue-cut-cell"
                      style={{ width: "90mm", height: "56mm" }}
                    >
                      {/* Disposable trim tag outside cut boundary */}
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          top: "-3.5mm",
                          left: "1mm",
                          fontSize: "5.5pt",
                          fontFamily: "ui-monospace, monospace",
                          color: "#8a8178"
                        }}
                      >
                        {trimTag}
                      </span>

                      <div
                        className="w-full h-full parchment-tone-1"
                        style={{
                          border: "0.35mm dashed rgba(107, 74, 43, 0.55)",
                          boxSizing: "border-box",
                          padding: "3.5mm 4.5mm",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          alignItems: "center",
                          textAlign: "center"
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            borderBottom: "0.3mm solid rgba(107, 74, 43, 0.3)",
                            paddingBottom: "1.5mm"
                          }}
                        >
                          <span
                            className="clue-font-en"
                            style={{
                              fontSize: "8.5pt",
                              fontWeight: 700,
                              letterSpacing: "0.1em",
                              color: meta.accentHex
                            }}
                          >
                            {meta.titleEn} VERIFIED
                          </span>
                          <NeutralSealMini color={meta.accentHex} />
                        </div>

                        <div style={{ padding: "1mm 0" }}>
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "ui-monospace, Consolas, monospace",
                              fontSize: "20pt",
                              fontWeight: 800,
                              letterSpacing: "0.08em",
                              color: "#2b190c"
                            }}
                          >
                            {tr.unlock_code}
                          </p>
                          <p
                            className="clue-font-ta"
                            style={{
                              margin: "1mm 0 0 0",
                              fontSize: "8pt",
                              fontWeight: 600,
                              color: meta.accentHex
                            }}
                          >
                            {meta.titleEn} ({meta.landmarkTa}) உறுதி செய்யப்பட்டது
                          </p>
                        </div>

                        <div style={{ borderTop: "0.3mm dotted rgba(107, 74, 43, 0.45)", paddingTop: "1.5mm", width: "100%" }}>
                          <p
                            className="clue-font-en"
                            style={{ margin: 0, fontSize: "7.8pt", fontWeight: 600, color: "#3b2413" }}
                          >
                            Bring this slip to the Station 6 Finale Table
                          </p>
                          <p
                            className="clue-font-ta"
                            style={{ margin: "0.6mm 0 0 0", fontSize: "7pt", color: "#4a3019" }}
                          >
                            இச்சீட்டை நிலையம் 6 இறுதி மேசைக்குக் கொண்டு வாருங்கள்
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
    </div>
  );
}
