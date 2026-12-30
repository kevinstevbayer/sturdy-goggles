"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { MOTION_TOKENS, useReducedMotion } from "@/lib/motion";
import { GlassButton } from "./GlassPrimitives";

/* -----------------------------------------------------------------------------
 * 10. BottomSheet (B1-4 Fixed):
 *     - Portaled directly to document.body so transformed/animated ancestors
 *       never clip the top of the dialog or restrict the backdrop scrim.
 *     - Flex column layout with max-h-[90dvh], sticky non-clipping header, and
 *       internally scrollable body.
 *     - Uses onCloseRef so parent re-renders on keystrokes never steal focus.
 * -------------------------------------------------------------------------- */
export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-lg"
}: BottomSheetProps) {
  const reducedMotion = useReducedMotion();
  const [portalReady, setPortalReady] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const activeInside = sheetRef.current?.contains(document.activeElement);
      if (activeInside) return;
      const firstInput = sheetRef.current?.querySelector<HTMLElement>(
        "input:not(:disabled), select:not(:disabled), textarea:not(:disabled)"
      );
      const fallback = sheetRef.current?.querySelector<HTMLElement>(
        'button:not([aria-label="Close"]):not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
      );
      (firstInput ?? fallback)?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const nodes = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (nodes.length === 0) return;
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
  }, [open]);

  if (!portalReady || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title ?? "Dialog"}
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
        >
          {/* Full-viewport Scrim (always covers 100vw x 100dvh) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.1 : 0.18 }}
            onClick={() => onCloseRef.current()}
            className="fixed inset-0"
            style={{ backgroundColor: "var(--scrim)" }}
          />

          {/* Solid-backed Sheet with non-clipping header & internal scroll body */}
          <motion.div
            ref={sheetRef}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 36 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 32 }}
            transition={reducedMotion ? { duration: 0.12 } : MOTION_TOKENS.springSheet}
            onTouchStart={(e) => {
              startYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = startYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              startYRef.current = null;
              if (startY !== null && endY !== null && endY - startY > 85) {
                onCloseRef.current();
              }
            }}
            className={
              "relative z-10 w-full glass-sheet sm:rounded-[32px] max-h-[90dvh] flex flex-col overflow-hidden " +
              maxWidthClass
            }
          >
            {/* Sticky Non-Clipping Header */}
            <div className="shrink-0 px-5 pt-4 pb-3 border-b border-[var(--rim-subtle)]">
              <div
                className="w-10 h-1.5 rounded-full bg-[var(--rim-subtle)] mx-auto mb-3 sm:hidden"
                aria-hidden="true"
              />
              {(title || subtitle) && (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {title && (
                      <h2 className="text-lg font-extrabold text-[var(--text)] leading-snug">
                        {title}
                      </h2>
                    )}
                    {subtitle && (
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onCloseRef.current()}
                    aria-label="Close"
                    className="w-11 h-11 -mt-1.5 -mr-1.5 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Internally Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 pb-7 safe-pb">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* -----------------------------------------------------------------------------
 * 11. BottomNav — Route/active-derived spring pill + real blur
 * -------------------------------------------------------------------------- */
export interface BottomNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

export interface BottomNavProps {
  items: BottomNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export function BottomNav({ items, activeId, onSelect, className = "" }: BottomNavProps) {
  const reducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Primary navigation"
      className={
        "fixed bottom-0 inset-x-0 z-40 px-3 pt-2 safe-pb pointer-events-none " + className
      }
    >
      <div className="pointer-events-auto max-w-md mx-auto glass-nav rounded-full p-1.5 flex items-center justify-between gap-1">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onSelect(item.id)}
              className={
                "relative flex-1 min-h-[48px] px-2 py-1.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors " +
                (isActive
                  ? "text-[var(--btn-primary-text)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]")
              }
            >
              {isActive && (
                <motion.span
                  layoutId="glass-bottom-nav-pill"
                  transition={reducedMotion ? { duration: 0.1 } : MOTION_TOKENS.springNav}
                  className="absolute inset-0 rounded-full bg-[var(--btn-primary-bg)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                {item.icon}
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-[var(--danger)] text-white text-[10px] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="relative z-10 truncate max-w-full leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* -----------------------------------------------------------------------------
 * 12. Toast — Non-blocking pill notification (portaled to body)
 * -------------------------------------------------------------------------- */
export interface ToastProps {
  open: boolean;
  tone?: "info" | "success" | "warning" | "danger";
  message: string;
  onDismiss?: () => void;
}

export function Toast({ open, tone = "info", message, onDismiss }: ToastProps) {
  const reducedMotion = useReducedMotion();
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  if (!portalReady || typeof document === "undefined") return null;

  const icon =
    tone === "success" ? (
      <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
    ) : tone === "danger" || tone === "warning" ? (
      <AlertTriangle
        className={
          "w-4 h-4 shrink-0 " +
          (tone === "danger" ? "text-[var(--danger)]" : "text-[var(--warning)]")
        }
      />
    ) : (
      <Info className="w-4 h-4 text-[var(--accent)] shrink-0" />
    );

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.18 }}
          className="fixed bottom-24 inset-x-4 z-[110] flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto glass-nav rounded-full px-4 py-3 flex items-center gap-2.5 max-w-md text-sm font-semibold text-[var(--text)]">
            {icon}
            <span className="leading-snug">{message}</span>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss"
                className="ml-1 w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* -----------------------------------------------------------------------------
 * 13. ConfirmDialog — Accessible modal confirmation dialog
 * -------------------------------------------------------------------------- */
export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  children
}: ConfirmDialogProps) {
  return (
    <BottomSheet open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        {description && (
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
        )}
        {children}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <GlassButton variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </GlassButton>
          <GlassButton
            variant={danger ? "danger" : "primary"}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </GlassButton>
        </div>
      </div>
    </BottomSheet>
  );
}
