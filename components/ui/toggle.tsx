"use client";

import { cx } from "@/lib/ui";

/**
 * An on/off switch with its label, for settings that filter a list, such as
 * Hide checked in (Khai, 2026-12-18: "should be toggle not checkbox"). A real
 * checkbox underneath with role="switch", so keyboards and screen readers get
 * a switch; at least 44 px tall.
 */
export function Toggle({
  label,
  checked,
  onChange,
  className,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        "inline-flex min-h-11 items-center gap-3",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cx(
          "peer-focus-visible:ring-gm-focus relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 peer-focus-visible:ring-4",
          checked ? "bg-gm-accent" : "bg-gm-border",
        )}
      >
        <span
          className={cx(
            "absolute left-1 size-5 rounded-full bg-gm-surface shadow transition-transform duration-200",
            checked && "translate-x-5",
          )}
        />
      </span>
      {label}
    </label>
  );
}
