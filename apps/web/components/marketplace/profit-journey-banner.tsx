"use client";

import {
  ArrowRight,
  Bell,
  LineChart,
  Radio,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: Radio, label: "Signal", description: "Guru strategy fires" },
  { icon: Bell, label: "Notification", description: "You get alerted" },
  { icon: ShoppingBag, label: "Order", description: "Routed to broker" },
  { icon: TrendingUp, label: "P&L", description: "Track your profit" },
] as const;

const JOURNEY_STEPS = [
  { icon: ShoppingBag, label: "Browse", description: "Pick a strategy" },
  { icon: Wallet, label: "Subscribe", description: "One-click follow" },
  { icon: LineChart, label: "Link broker", description: "Paper or live" },
  { icon: TrendingUp, label: "Earn", description: "Signals execute" },
] as const;

type ProfitJourneyBannerProps = {
  variant?: "signals" | "journey";
  className?: string;
  title?: string;
};

export function ProfitJourneyBanner({
  variant = "signals",
  className,
  title,
}: ProfitJourneyBannerProps) {
  const steps = variant === "journey" ? JOURNEY_STEPS : STEPS;
  const heading =
    title ?? (variant === "journey" ? "Your profit journey" : "How you profit");

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-gradient-to-br from-primary/5 via-card to-card p-4 sm:p-5",
        className
      )}
    >
      <p className="mb-4 text-sm font-semibold text-foreground">{heading}</p>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:items-start sm:justify-between sm:gap-2">
        {steps.map((step, i) => (
          <div key={step.label} className="flex items-start gap-2 sm:flex-1 sm:flex-col sm:items-center sm:text-center">
            <div className="flex items-center gap-2 sm:flex-col">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <step.icon className="h-4 w-4" aria-hidden />
              </div>
              {i < steps.length - 1 && (
                <ArrowRight
                  className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:mx-1 sm:block lg:hidden"
                  aria-hidden
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">{step.label}</p>
              <p className="text-[10px] leading-snug text-muted-foreground sm:mt-0.5">
                {step.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfitJourneyTimeline({
  steps,
  className,
}: {
  steps: Array<{ label: string; done: boolean; date?: string }>;
  className?: string;
}) {
  return (
    <ol className={cn("relative space-y-0", className)}>
      {steps.map((step, i) => (
        <li key={step.label} className="flex gap-3 pb-4 last:pb-0">
          <div className="flex flex-col items-center">
            <div
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                step.done
                  ? "bg-success/15 text-success"
                  : "border border-border bg-muted text-muted-foreground"
              )}
            >
              {i + 1}
            </div>
            {i < steps.length - 1 && (
              <div
                className={cn(
                  "mt-1 w-px flex-1 min-h-[16px]",
                  step.done ? "bg-success/30" : "bg-border"
                )}
              />
            )}
          </div>
          <div className="min-w-0 pt-0.5">
            <p className={cn("text-sm font-medium", !step.done && "text-muted-foreground")}>
              {step.label}
            </p>
            {step.date && (
              <p className="text-xs text-muted-foreground">{step.date}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
