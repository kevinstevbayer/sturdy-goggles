"use client";

import type { ClueLanguageMode } from "@/components/print/ParchmentClueCard";
import { paginateItems } from "@/lib/print/stationPrintConfig";
import { HEADS_UP_DECK, type HeadsUpDifficulty } from "@/lib/quests/headsUpDeck";

interface HeadsUpPrintablesProps {
  difficultyFilter: "ALL" | HeadsUpDifficulty;
  languageMode: ClueLanguageMode;
  showHints: boolean;
}

export function HeadsUpPrintables({
  difficultyFilter,
  languageMode,
  showHints
}: HeadsUpPrintablesProps) {
  const cards = HEADS_UP_DECK.filter(
    (c) => difficultyFilter === "ALL" || c.difficulty === difficultyFilter
  );
  // 2 cols x 4 rows = 8 big forehead-readable cards per A4 portrait sheet (90mm x 64mm)
  const pages = paginateItems(cards, 8);

  return (
    <div className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
      {pages.map((pageCards, pageIdx) => (
        <section
          key={"headsup-page-" + pageIdx}
          className="a4-sheet"
          style={{
            padding: "9mm",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center"
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 90mm)",
              gridAutoRows: "64mm",
              columnGap: "6mm",
              rowGap: "6mm",
              justifyContent: "center"
            }}
          >
            {pageCards.map((card) => {
              const isEasy = card.difficulty === "easy";
              const accent = isEasy ? "#166534" : "#9a3412";
              const enFontPt = card.en.length > 13 ? 17.5 : 21;
              const taFontPt = card.ta.length > 13 ? 13 : 16;

              return (
                <div
                  key={"hu-" + card.id}
                  className="clue-cut-cell"
                  style={{ width: "90mm", height: "64mm" }}
                >
                  <div
                    className={"w-full h-full parchment-tone-" + (card.id % 3)}
                    style={{
                      border: "0.4mm dashed rgba(92, 61, 34, 0.6)",
                      boxSizing: "border-box",
                      padding: "3.5mm 4.5mm",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      alignItems: "center",
                      textAlign: "center",
                      position: "relative"
                    }}
                  >
                    {/* Top bar: Station 5 label + Difficulty badge */}
                    <div
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderBottom: "0.3mm solid rgba(107, 74, 43, 0.28)",
                        paddingBottom: "1.4mm"
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "system-ui, sans-serif",
                          fontSize: "6.8pt",
                          fontWeight: 700,
                          letterSpacing: "0.1em",
                          color: "#6b4a2b"
                        }}
                      >
                        HEADS UP · #{String(card.id).padStart(2, "0")}
                      </span>
                      <span
                        style={{
                          fontFamily: "system-ui, sans-serif",
                          fontSize: "6.5pt",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: accent,
                          border: "0.3mm solid " + accent,
                          borderRadius: "3px",
                          padding: "0.5mm 2mm"
                        }}
                      >
                        {isEasy ? "EASY" : "MEDIUM"}
                      </span>
                    </div>

                    {/* Center: Giant forehead-readable Biblical Name */}
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        alignItems: "center",
                        gap: "1.8mm",
                        padding: "1mm 0"
                      }}
                    >
                      {languageMode !== "ta" && (
                        <p
                          className="clue-font-en"
                          style={{
                            margin: 0,
                            fontSize: enFontPt + "pt",
                            fontWeight: 800,
                            lineHeight: 1.1,
                            color: "#1c1208"
                          }}
                        >
                          {card.en}
                        </p>
                      )}
                      {languageMode !== "en" && (
                        <p
                          className="clue-font-ta"
                          style={{
                            margin: 0,
                            fontSize: taFontPt + "pt",
                            fontWeight: 700,
                            lineHeight: 1.2,
                            color: "#3b2413"
                          }}
                        >
                          {card.ta}
                        </p>
                      )}
                    </div>

                    {/* Bottom: Optional short acting cue for teammates */}
                    {showHints ? (
                      <div
                        style={{
                          width: "100%",
                          borderTop: "0.3mm dotted rgba(107, 74, 43, 0.45)",
                          paddingTop: "1.4mm"
                        }}
                      >
                        {languageMode !== "ta" && (
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "system-ui, sans-serif",
                              fontSize: "7.3pt",
                              fontWeight: 600,
                              color: "#4a3019"
                            }}
                          >
                            Act: {card.hintEn}
                          </p>
                        )}
                        {languageMode !== "en" && (
                          <p
                            className="clue-font-ta"
                            style={{
                              margin: "0.4mm 0 0 0",
                              fontSize: "6.8pt",
                              color: "#5c3d22"
                            }}
                          >
                            {card.hintTa}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div style={{ height: "2mm" }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
