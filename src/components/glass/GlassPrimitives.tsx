"use client";

import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes
} from "react";
import { ChevronDown, Loader2 } from "lucide-react";

/* -----------------------------------------------------------------------------
 * 1. GlassCard — Translucent surface (no backdrop-filter so scrolling stays 60fps)
 * -------------------------------------------------------------------------- */
export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  error?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

export function GlassCard({
  interactive = false,
  error = false,
  padding = "md",
  className = "",
  children,
  ...rest
}: GlassCardProps) {
  const padCls =
    padding === "none" ? "" : padding === "sm" ? "p-3" : padding === "lg" ? "p-6" : "p-4";
  return (
    <div
      className={
        "glass-card " +
        padCls +
        " " +
        (error ? "border-[var(--danger)] " : "") +
        (interactive
          ? "cursor-pointer active:scale-[0.985] transition-transform duration-150 "
          : "") +
        className
      }
      {...rest}
    >
      {children}
    </div>
  );
}

/* -----------------------------------------------------------------------------
 * 2. GlassButton — Full pill, >=48px touch target, 4 variants + loading/disabled
 * -------------------------------------------------------------------------- */
export type GlassButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type GlassButtonSize = "md" | "lg";

export interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
}

export function GlassButton({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  leftIcon,
  disabled,
  className = "",
  children,
  ...rest
}: GlassButtonProps) {
  const isDisabled = disabled || loading;

  const variantCls =
    variant === "primary"
      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-transparent shadow-sm"
      : variant === "danger"
        ? "bg-[var(--danger)] text-white border border-transparent shadow-sm"
        : variant === "ghost"
          ? "bg-transparent text-[var(--text)] border border-transparent hover:bg-[var(--surface)]"
          : "bg-[var(--btn-secondary-bg)] text-[var(--btn-secondary-text)] border border-[var(--rim-subtle)]";

  const sizeCls = size === "lg" ? "min-h-[56px] px-6 text-base" : "min-h-[48px] px-5 text-sm";

  return (
    <button
      type={rest.type ?? "button"}
      disabled={isDisabled}
      className={
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-tight select-none transition-transform duration-150 active:scale-[0.97] disabled:opacity-55 disabled:cursor-not-allowed disabled:active:scale-100 " +
        variantCls +
        " " +
        sizeCls +
        " " +
        (fullWidth ? "w-full " : "") +
        className
      }
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
    </button>
  );
}

/* -----------------------------------------------------------------------------
 * 3. GlassInput — Full pill input with label, error, and 16px iOS-safe font
 * -------------------------------------------------------------------------- */
export interface GlassInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
}

export function GlassInput({
  label,
  error,
  hint,
  leftSlot,
  rightSlot,
  id,
  className = "",
  ...rest
}: GlassInputProps) {
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-[var(--text-muted)] px-1">
          {label}
        </label>
      )}
      <div
        className={
          "relative flex items-center min-h-[48px] rounded-full bg-[var(--surface-strong)] border transition-colors " +
          (error ? "border-[var(--danger)]" : "border-[var(--rim-subtle)] focus-within:border-[var(--accent)]")
        }
      >
        {leftSlot && <span className="pl-4 text-[var(--text-muted)] shrink-0">{leftSlot}</span>}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          className={
            "w-full min-h-[48px] bg-transparent px-4 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-55 " +
            (leftSlot ? "pl-2 " : "") +
            (rightSlot ? "pr-2 " : "") +
            className
          }
          {...rest}
        />
        {rightSlot && <span className="pr-3 shrink-0">{rightSlot}</span>}
      </div>
      {error ? (
        <p role="alert" className="text-xs font-semibold text-[var(--danger)] px-2">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--text-muted)] px-2">{hint}</p>
      ) : null}
    </div>
  );
}

/* -----------------------------------------------------------------------------
 * 4. Select — Full pill native select with custom chevron
 * -------------------------------------------------------------------------- */
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string | null;
}

export function Select({ label, error, id, className = "", children, ...rest }: SelectProps) {
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-[var(--text-muted)] px-1">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          className={
            "w-full min-h-[48px] appearance-none rounded-full bg-[var(--surface-strong)] text-[var(--text)] border pl-4 pr-10 text-base font-medium focus:outline-none disabled:opacity-55 " +
            (error ? "border-[var(--danger)] " : "border-[var(--rim-subtle)] focus:border-[var(--accent)] ") +
            className
          }
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          className="w-4 h-4 text-[var(--text-muted)] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p role="alert" className="text-xs font-semibold text-[var(--danger)] px-2">
          {error}
        </p>
      )}
    </div>
  );
}

/* -----------------------------------------------------------------------------
 * 5. StatusPill — Colour + Icon + Text (never colour alone)
 * -------------------------------------------------------------------------- */
export type StatusTone = "neutral" | "accent" | "success" | "warning" | "danger";

export interface StatusPillProps {
  tone?: StatusTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function StatusPill({ tone = "neutral", icon, children, className = "" }: StatusPillProps) {
  const toneCls =
    tone === "accent"
      ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
      : tone === "success"
        ? "bg-[var(--success-soft)] text-[var(--success)] border-[var(--success)]/30"
        : tone === "warning"
          ? "bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/30"
          : tone === "danger"
            ? "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/30"
            : "bg-[var(--surface-strong)] text-[var(--text-muted)] border-[var(--rim-subtle)]";

  return (
    <span
      className={
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold tracking-wide uppercase whitespace-nowrap " +
        toneCls +
        " " +
        className
      }
    >
      {icon && <span className="shrink-0" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

/* -----------------------------------------------------------------------------
 * 6. StatTile — Tabular KPI tile with loading skeleton state
 * -------------------------------------------------------------------------- */
export interface StatTileProps {
  label: string;
  value: ReactNode;
  sublabel?: string;
  tone?: StatusTone;
  loading?: boolean;
  className?: string;
}

export function StatTile({
  label,
  value,
  sublabel,
  tone = "neutral",
  loading = false,
  className = ""
}: StatTileProps) {
  const valueColor =
    tone === "accent"
      ? "text-[var(--accent)]"
      : tone === "success"
        ? "text-[var(--success)]"
        : tone === "warning"
          ? "text-[var(--warning)]"
          : tone === "danger"
            ? "text-[var(--danger)]"
            : "text-[var(--text)]";

  return (
    <GlassCard
      padding="md"
      className={
        "flex flex-col justify-between gap-1 " +
        (tone === "danger" ? "border-[var(--danger)]/50 " : "") +
        className
      }
    >
      <span className="text-xs font-semibold text-[var(--text-muted)]">{label}</span>
      {loading ? (
        <Skeleton className="h-7 w-16 rounded-lg mt-1" />
      ) : (
        <span className={"text-[28px] leading-tight font-extrabold tabular-nums " + valueColor}>
          {value}
        </span>
      )}
      {sublabel && <span className="text-xs text-[var(--text-muted)]">{sublabel}</span>}
    </GlassCard>
  );
}

/* -----------------------------------------------------------------------------
 * 7. Skeleton — Smooth shimmer placeholder
 * -------------------------------------------------------------------------- */
export function Skeleton({ className = "h-4 w-full rounded-full" }: { className?: string }) {
  return <div aria-hidden="true" className={"glass-skeleton " + className} />;
}

/* -----------------------------------------------------------------------------
 * 8. EmptyState — Centered empty screen with optional primary CTA
 * -------------------------------------------------------------------------- */
export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className = "" }: EmptyStateProps) {
  return (
    <GlassCard
      padding="lg"
      className={"flex flex-col items-center justify-center text-center gap-3 py-8 " + className}
    >
      {icon && (
        <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
          {icon}
        </div>
      )}
      <div className="space-y-1 max-w-sm">
        <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
        {description && <p className="text-sm text-[var(--text-muted)]">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </GlassCard>
  );
}

/* -----------------------------------------------------------------------------
 * 9. PageHeader — Persistent top header (never unmounts on tab switch)
 * -------------------------------------------------------------------------- */
export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  badge,
  leftSlot,
  rightSlot,
  className = ""
}: PageHeaderProps) {
  return (
    <header
      className={
        "sticky top-0 z-30 glass-nav border-x-0 border-t-0 px-4 py-3 safe-pt " + className
      }
    >
      <div className="flex items-center justify-between gap-3 max-w-6xl mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          {leftSlot}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)] truncate">
                {title}
              </h1>
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>
            )}
          </div>
        </div>
        {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
      </div>
    </header>
  );
}
