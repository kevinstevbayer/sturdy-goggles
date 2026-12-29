"use client";

import { useEffect } from "react";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import type { TeamRow } from "@/lib/types/domain";

interface HubCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teams: TeamRow[];
  onSelectTab: (tab: string) => void;
  onSelectTeam: (teamId: string) => void;
  onPrintCards: () => void;
  onPrintClues?: () => void;
  onPrintCertificates: () => void;
}

export function HubCommandPalette({
  open,
  onOpenChange,
  teams,
  onSelectTab,
  onSelectTeam,
  onPrintCards,
  onPrintClues,
  onPrintCertificates
}: HubCommandPaletteProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 flex items-start justify-center pt-[12vh] p-4 z-50"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-lg glass-card overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Hub Command Palette">
          <div className="flex items-center gap-2 px-3.5 border-b border-[var(--rim-subtle)]">
            <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            <Command.Input
              autoFocus
              placeholder="Jump to tab, team #, church, or action..."
              className="w-full h-12 bg-transparent text-sm focus:outline-none"
            />
          </div>
          <Command.List className="max-h-80 overflow-y-auto p-2 text-sm space-y-2">
            <Command.Empty className="py-6 text-center text-xs text-[var(--text-muted)]">
              No matching commands or teams.
            </Command.Empty>

            <Command.Group heading="Navigation" className="text-[11px] font-semibold text-[var(--text-muted)] px-2">
              {[
                { id: "leaderboard", label: "Leaderboard" },
                { id: "dispatch", label: "Dispatch & Course Map" },
                { id: "teams", label: "Teams & Bulk Import" },
                { id: "stations", label: "Stations" },
                { id: "attempts", label: "Attempts & Integrity Filters" },
                { id: "devices", label: "Devices, Broadcasts & Incidents" },
                { id: "roles", label: "Roles & Takeover QRs" },
                { id: "settings", label: "Settings" },
                { id: "export", label: "Export & Finalize" }
              ].map((item) => (
                <Command.Item
                  key={item.id}
                  onSelect={() => {
                    onSelectTab(item.id);
                    onOpenChange(false);
                  }}
                  className="px-2.5 py-2 rounded-[24px] text-[var(--text)] cursor-pointer aria-selected:bg-[var(--btn-primary-bg)] aria-selected:text-[var(--btn-primary-text)]"
                >
                  {item.label}
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group heading="Print" className="text-[11px] font-semibold text-[var(--text-muted)] px-2">
              <Command.Item
                onSelect={() => {
                  onPrintCards();
                  onOpenChange(false);
                }}
                className="px-2.5 py-2 rounded-[24px] text-[var(--text)] cursor-pointer aria-selected:bg-[var(--btn-primary-bg)] aria-selected:text-[var(--btn-primary-text)]"
              >
                Print Team QR Cards
              </Command.Item>
              {onPrintClues && (
                <Command.Item
                  onSelect={() => {
                    onPrintClues();
                    onOpenChange(false);
                  }}
                  className="px-2.5 py-2 rounded-[24px] text-[var(--text)] cursor-pointer aria-selected:bg-[var(--btn-primary-bg)] aria-selected:text-[var(--btn-primary-text)]"
                >
                  Print Clue Envelopes &amp; Finale Master Sheet
                </Command.Item>
              )}
              <Command.Item
                onSelect={() => {
                  onPrintCertificates();
                  onOpenChange(false);
                }}
                className="px-2.5 py-2 rounded-[24px] text-[var(--text)] cursor-pointer aria-selected:bg-[var(--btn-primary-bg)] aria-selected:text-[var(--btn-primary-text)]"
              >
                Print A4 Award Certificates
              </Command.Item>
            </Command.Group>

            {teams.length > 0 && (
              <Command.Group heading="Teams" className="text-[11px] font-semibold text-[var(--text-muted)] px-2">
                {teams.slice(0, 30).map((tm) => (
                  <Command.Item
                    key={tm.id}
                    value={"team " + tm.number + " " + tm.church + " " + (tm.team_name ?? "")}
                    onSelect={() => {
                      onSelectTeam(tm.id);
                      onOpenChange(false);
                    }}
                    className="px-2.5 py-2 rounded-[24px] text-[var(--text)] cursor-pointer aria-selected:bg-[var(--btn-primary-bg)] aria-selected:text-[var(--btn-primary-text)] tabular-nums"
                  >
                    #{tm.number} · {tm.church} {tm.team_name ? "(" + tm.team_name + ")" : ""}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
