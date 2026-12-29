"use client";

import { useId, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PinCodeInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string | null;
  label?: string;
  autoFocus?: boolean;
}

/**
 * 6-cell masked PIN input backed by a single numeric input (inputMode="numeric")
 * so Android/iOS open the native numeric keypad seamlessly, with show/hide toggle.
 */
export function PinCodeInput({
  value,
  onChange,
  disabled = false,
  error = null,
  label = "Role PIN",
  autoFocus = false
}: PinCodeInputProps) {
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();

  const digits = value.replace(/\D/g, "").slice(0, 6);

  return (
    <div className="w-full space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <label htmlFor={inputId} className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </label>
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          disabled={disabled}
          aria-label={revealed ? "Hide PIN" : "Show PIN"}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-full text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors"
        >
          {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>{revealed ? "Hide" : "Show"}</span>
        </button>
      </div>

      {/* Relative container holding the real numeric input + 6 visual cells */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="relative cursor-text"
      >
        <input
          ref={inputRef}
          id={inputId}
          type={revealed ? "text" : "password"}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus={autoFocus}
          disabled={disabled}
          value={digits}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          aria-invalid={error ? true : undefined}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
        />

        <div className="grid grid-cols-6 gap-2" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const char = digits[idx] ?? "";
            const isCurrent = focused && (idx === digits.length || (digits.length === 6 && idx === 5));
            return (
              <div
                key={idx}
                className={
                  "h-14 rounded-2xl flex items-center justify-center text-xl font-extrabold tabular-nums border transition-all duration-150 " +
                  (error
                    ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                    : isCurrent
                      ? "border-[var(--accent)] bg-[var(--surface-strong)] ring-2 ring-[var(--accent)]/35 text-[var(--text)]"
                      : char
                        ? "border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-[var(--text)]"
                        : "border-[var(--rim-subtle)] bg-[var(--surface)] text-[var(--text-muted)]")
                }
              >
                {char ? (
                  revealed ? (
                    char
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--text)]" />
                  )
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]/30" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-semibold text-[var(--danger)] px-1">
          {error}
        </p>
      )}
    </div>
  );
}
