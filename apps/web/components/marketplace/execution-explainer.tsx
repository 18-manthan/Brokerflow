"use client";

import { FlaskConical, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { ExecutionModeToggle } from "@/components/marketplace/execution-mode-toggle";
import type { ExecutionMode } from "@/lib/api";

export function ExecutionExplainer({
  value,
  onChange,
  disabled,
  className,
}: {
  value: ExecutionMode;
  onChange?: (mode: ExecutionMode) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-muted/20 p-4 space-y-4",
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Execution mode</p>
          <p className="text-xs text-muted-foreground">
            Practice risk-free or trade with real capital — your choice, your broker.
          </p>
        </div>
        {onChange ? (
          <ExecutionModeToggle value={value} onChange={onChange} disabled={disabled} size="md" />
        ) : (
          <ExecutionModeToggle value={value} onChange={() => {}} disabled size="md" />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className={cn(
            "rounded-md border p-3 transition-colors",
            value === "paper"
              ? "border-sky-500/40 bg-sky-500/5"
              : "border-border bg-card"
          )}
        >
          <div className="mb-1 flex items-center gap-2 text-sm font-medium">
            <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden />
            Paper trading
          </div>
          <p className="text-xs text-muted-foreground">
            Simulated fills with virtual cash. Test strategies with zero financial risk.
          </p>
        </div>
        <div
          className={cn(
            "rounded-md border p-3 transition-colors",
            value === "live"
              ? "border-emerald-500/40 bg-emerald-500/5"
              : "border-border bg-card"
          )}
        >
          <div className="mb-1 flex items-center gap-2 text-sm font-medium">
            <Zap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
            Live trading
          </div>
          <p className="text-xs text-muted-foreground">
            Real orders on your linked broker. Your funds stay in your account — we never hold them.
          </p>
        </div>
      </div>
    </div>
  );
}
