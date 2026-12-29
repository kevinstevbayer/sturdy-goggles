"use client";

import {
  AlertTriangle,
  ClipboardList,
  Download,
  KeyRound,
  LogOut,
  Radio,
  Settings,
  Smartphone
} from "lucide-react";
import {
  BottomSheet,
  EclipseToggle,
  GlassButton,
  StatusPill,
  SunlightToggle
} from "@/components/glass";

export type HubMoreTabId = "attempts" | "devices" | "roles" | "settings" | "export";

interface HubMoreSheetProps {
  open: boolean;
  onClose: () => void;
  activeTab: string;
  isPracticeMode: boolean;
  onSelectTab: (tab: HubMoreTabId) => void;
  onSignOut: () => void;
}

const MORE_ITEMS: { id: HubMoreTabId; label: string; icon: typeof ClipboardList }[] = [
  { id: "attempts", label: "Attempts", icon: ClipboardList },
  { id: "devices", label: "Devices & Comms", icon: Smartphone },
  { id: "roles", label: "Roles & PINs", icon: KeyRound },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "export", label: "Export & Finalize", icon: Download }
];

/**
 * Solid-backed More Menu BottomSheet (Section 6 & 7):
 *  - Uses --surface-sheet so underlying page text never ghosts through
 *  - Prominent PRACTICE mode label
 *  - Attempts, Devices, Roles, Settings, Export
 *  - 0.5x EclipseToggle + separate SunlightToggle
 *  - Sign out separated in danger colour
 */
export function HubMoreSheet({
  open,
  onClose,
  activeTab,
  isPracticeMode,
  onSelectTab,
  onSignOut
}: HubMoreSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="More" subtitle="Operations & Display">
      <div className="space-y-4">
        {/* Prominent PRACTICE / LIVE status bar */}
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface)] border border-[var(--rim-subtle)] px-3.5 py-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Event Mode
          </span>
          {isPracticeMode ? (
            <StatusPill tone="warning" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
              PRACTICE MODE
            </StatusPill>
          ) : (
            <StatusPill tone="success" icon={<Radio className="w-3.5 h-3.5" />}>
              LIVE EVENT
            </StatusPill>
          )}
        </div>

        {/* Secondary Hub routes */}
        <div className="space-y-1.5">
          {MORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onClose();
                }}
                className={
                  "w-full min-h-[48px] px-4 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors active:scale-[0.98] " +
                  (selected
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]"
                    : "bg-[var(--surface)] text-[var(--text)] border border-[var(--rim-subtle)]")
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Theme & Sunlight Controls (0.5x EclipseToggle + SunlightToggle) */}
        <div className="pt-3 border-t border-[var(--rim-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <span className="text-sm font-semibold text-[var(--text)]">Theme</span>
            <EclipseToggle scale={0.34} />
          </div>
          <div className="flex items-center justify-between gap-3 px-1">
            <span className="text-sm font-semibold text-[var(--text)]">Outdoor readability</span>
            <SunlightToggle compact />
          </div>
        </div>

        {/* Sign out separated in danger colour */}
        <div className="pt-3 border-t border-[var(--rim-subtle)]">
          <GlassButton
            variant="danger"
            fullWidth
            leftIcon={<LogOut className="w-4 h-4" />}
            onClick={() => {
              onClose();
              onSignOut();
            }}
          >
            Sign out
          </GlassButton>
        </div>
      </div>
    </BottomSheet>
  );
}
