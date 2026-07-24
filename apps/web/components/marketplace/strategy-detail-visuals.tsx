"use client";

import {
  Activity,
  Percent,
  Shield,
  Target,
  TrendingDown,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StrategyPerformance } from "@/lib/api";
import { estimateReturn, formatReturnPct } from "@/lib/performance-visuals";

type MetricItem = {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: "positive" | "negative" | "neutral";
};

export function StrategyMetricsGrid({
  performance,
  className,
}: {
  performance?: StrategyPerformance | null;
  className?: string;
}) {
  if (!performance || performance.trust_score == null) {
    return (
      <p className="text-sm text-muted-foreground">Performance metrics pending backtest</p>
    );
  }

  const estReturn = estimateReturn(performance);
  const items: MetricItem[] = [
    {
      label: "Est. return",
      value: formatReturnPct(estReturn),
      icon: Percent,
      tone: estReturn != null && estReturn >= 0 ? "positive" : "negative",
    },
    {
      label: "Max drawdown",
      value:
        performance.max_drawdown != null
          ? `${(performance.max_drawdown * 100).toFixed(1)}%`
          : "—",
      icon: TrendingDown,
      tone: "negative",
    },
    {
      label: "Win rate",
      value:
        performance.win_rate != null
          ? `${(performance.win_rate * 100).toFixed(0)}%`
          : "—",
      icon: Target,
      tone: "positive",
    },
    {
      label: "Sharpe",
      value: performance.sharpe?.toFixed(2) ?? "—",
      icon: Activity,
      tone: (performance.sharpe ?? 0) >= 1 ? "positive" : "neutral",
    },
    {
      label: "Trust score",
      value: performance.trust_score?.toFixed(0) ?? "—",
      icon: Shield,
      tone: (performance.trust_score ?? 0) >= 70 ? "positive" : "neutral",
    },
  ];

  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5", className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-border bg-muted/20 p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {item.label}
            </p>
            <div
              className={cn(
                "rounded-md p-1.5",
                item.tone === "positive" && "bg-success/10 text-success",
                item.tone === "negative" && "bg-destructive/10 text-destructive",
                item.tone === "neutral" && "bg-primary/10 text-primary"
              )}
            >
              <item.icon className="h-3.5 w-3.5" aria-hidden />
            </div>
          </div>
          <p
            className={cn(
              "text-lg font-semibold tabular-nums",
              item.label === "Est. return" &&
                estReturn != null &&
                (estReturn >= 0 ? "text-success" : "text-destructive")
            )}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function ProfitStepper({ className }: { className?: string }) {
  const steps = [
    { n: 1, title: "Browse", desc: "Explore guru strategies" },
    { n: 2, title: "Subscribe", desc: "Follow with one click" },
    { n: 3, title: "Link broker", desc: "Paper or live account" },
    { n: 4, title: "Earn", desc: "Signals become orders" },
  ];

  return (
    <ol className={cn("grid gap-3 sm:grid-cols-4", className)}>
      {steps.map((step, i) => (
        <li key={step.title} className="relative rounded-lg border border-border p-3">
          <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {step.n}
          </div>
          <p className="text-sm font-semibold">{step.title}</p>
          <p className="text-xs text-muted-foreground">{step.desc}</p>
          {i < steps.length - 1 && (
            <div
              className="absolute -right-2 top-1/2 hidden h-px w-4 -translate-y-1/2 bg-border sm:block"
              aria-hidden
            />
          )}
        </li>
      ))}
    </ol>
  );
}
