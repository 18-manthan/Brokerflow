"use client";

import { cn } from "@/lib/utils";
import type { ExecutionMode } from "@/lib/api";

export function ExecutionModeToggle({
  value,
  onChange,
  disabled,
  size = "sm",
}: {
  value: ExecutionMode;
  onChange: (mode: ExecutionMode) => void;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "inline-flex rounded-md border border-border p-0.5",
        size === "md" && "text-sm"
      )}
      role="group"
      aria-label="Execution mode"
    >
      {(["paper", "live"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          disabled={disabled}
          onClick={() => onChange(mode)}
          className={cn(
            "rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors",
            value === mode
              ? mode === "paper"
                ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "text-muted-foreground hover:text-foreground",
            disabled && "opacity-50"
          )}
        >
          {mode}
        </button>
      ))}
    </div>
  );
}

export function ExecutionModeBadge({ mode }: { mode: ExecutionMode }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        mode === "paper"
          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      )}
    >
      {mode}
    </span>
  );
}
