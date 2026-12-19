"use client";

import { useId, useState, type ReactNode } from "react";
import type { EventStatus } from "@/lib/events";
import { Toggle } from "@/components/ui/toggle";
import { cx } from "@/lib/ui";

/** Small building blocks for the standard admin look (ADR-021). */

export const Card = ({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) => (
  <section
    aria-label={title}
    className="overflow-hidden rounded-gm border border-gm-border bg-gm-surface"
  >
    <header className="flex items-center justify-between gap-3 border-b border-gm-border bg-gm-bg px-4 py-2.5">
      <h2 className="m-0 text-base font-bold">{title}</h2>
      {actions}
    </header>
    <div className="p-4">{children}</div>
  </section>
);

const STATUS_STYLE: Record<EventStatus, string> = {
  live: "bg-gm-success text-white ring-gm-success",
  ended: "bg-gm-text text-gm-surface ring-gm-text",
};

export const StatusBadge = ({ status }: { status: EventStatus }) => (
  <span
    className={cx(
      "rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase ring-1",
      STATUS_STYLE[status],
    )}
  >
    {status}
  </span>
);

/** A number on a dashboard: a small label over the value. Goes in a <dl>. */
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5 rounded-gm bg-gm-bg p-3">
      <dt className="text-xs font-bold text-gm-text-muted">{label}</dt>
      <dd className="m-0 text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

export const field =
  "min-h-11 w-full min-w-0 rounded-gm border border-gm-border bg-gm-surface px-3 text-base text-gm-text placeholder:text-gm-text-muted";

/** An admin button's look, for a button that does its own thing (End early's second ask). */
export const adminButtonLook = (tone: "primary" | "secondary" | "danger") =>
  cx(
    "inline-flex min-h-11 items-center justify-center rounded-gm px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50",
    tone === "primary" && "bg-gm-accent text-gm-text-on-accent hover:bg-gm-accent-hover",
    tone === "secondary" && "border border-gm-border bg-gm-surface text-gm-text hover:bg-gm-bg",
    tone === "danger" && "border border-gm-danger bg-gm-surface text-gm-danger hover:bg-gm-bg",
  );

export function AdminButton({
  children,
  onClick,
  tone = "primary",
  disabled,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={adminButtonLook(tone)}>
      {children}
    </button>
  );
}

/**
 * A choice and the button that acts on it, drawn as one control under one
 * label, so it's plain the button goes with that list. With `sure`, the
 * button asks once more (for something hard to undo).
 */
export function PickAndGo({
  label,
  options,
  value,
  onChange,
  button,
  onGo,
  disabled = false,
  tone = "secondary",
  sure,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  button: string;
  onGo: () => void;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "danger";
  /** The second ask's button, like "Reset it". */
  sure?: string;
}) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <div className="flex min-w-0">
        <select
          id={id}
          value={value}
          disabled={asking}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          className={cx(field, "flex-1 rounded-r-none")}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {asking ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setAsking(false);
              onGo();
            }}
            className={cx(adminButtonLook("danger"), "-ml-px shrink-0 rounded-l-none")}
          >
            {sure}
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || !value}
            onClick={() => {
              if (sure) setAsking(true);
              else onGo();
            }}
            className={cx(adminButtonLook(tone), "-ml-px shrink-0 rounded-l-none")}
          >
            {button}
          </button>
        )}
      </div>
      {asking && (
        <button
          type="button"
          onClick={() => {
            setAsking(false);
          }}
          className="min-h-11 justify-self-start text-sm font-bold text-gm-text-muted underline underline-offset-4"
        >
          Cancel
        </button>
      )}
    </div>
  );
}

/** Two or three choices drawn as one joined row of buttons; the chosen one is filled. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-1">
      <span className="text-sm font-bold">{label}</span>
      <div role="group" aria-label={label} className="flex">
        {options.map((o, i) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            disabled={disabled === true || o.disabled === true}
            onClick={() => {
              onChange(o.value);
            }}
            className={cx(
              "min-h-11 flex-1 border px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none",
              i === 0 ? "rounded-l-gm" : "-ml-px",
              i === options.length - 1 && "rounded-r-gm",
              value === o.value
                ? "relative border-gm-accent bg-gm-accent text-gm-text-on-accent"
                : "border-gm-border bg-gm-surface text-gm-text hover:bg-gm-bg",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A two-state setting in Controls as a switch (QA round G, Khai: "everywhere
 * in admin where a button switches two states it should be a toggle"). With
 * `confirm`, flipping it asks once more first, for a change the room sees.
 */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
  confirm,
}: {
  label: string;
  /** One line under the switch saying what on means. */
  hint?: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  /** The second ask's buttons, like { on: "Yes, open teams", off: "Yes, close teams" }. */
  confirm?: { on: string; off: string };
}) {
  const [asking, setAsking] = useState<boolean | null>(null);
  return (
    <div className="grid gap-1">
      <Toggle
        label={label}
        checked={checked}
        disabled={disabled || asking !== null}
        onChange={(on) => {
          if (confirm) setAsking(on);
          else onChange(on);
        }}
        className="font-bold"
      />
      {/* Lined up with the label, past the 48 px switch and its gap. */}
      {hint && <p className="m-0 pl-15 text-sm text-pretty text-gm-text-muted">{hint}</p>}
      {asking !== null && confirm && (
        <span className="inline-flex flex-wrap gap-2 pl-15">
          <AdminButton
            tone={asking ? "primary" : "danger"}
            disabled={disabled}
            onClick={() => {
              setAsking(null);
              onChange(asking);
            }}
          >
            {asking ? confirm.on : confirm.off}
          </AdminButton>
          <AdminButton
            tone="secondary"
            onClick={() => {
              setAsking(null);
            }}
          >
            Cancel
          </AdminButton>
        </span>
      )}
    </div>
  );
}
