"use client";

import { cn } from "@/lib/utils";
import type { EquityPoint } from "@/lib/performance-visuals";

type SparklineProps = {
  data: EquityPoint[];
  className?: string;
  height?: number;
  positive?: boolean;
};

export function Sparkline({ data, className, height = 40, positive }: SparklineProps) {
  if (data.length < 2) {
    return (
      <div
        className={cn("rounded-md bg-muted/40", className)}
        style={{ height }}
        aria-hidden
      />
    );
  }

  const values = data.map((d) => d.equity);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 120;
  const pad = 2;

  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = pad + (1 - (v - min) / range) * (height - pad * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const isUp = values[values.length - 1] >= values[0];
  const up = positive ?? isUp;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="Performance sparkline"
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={up ? "hsl(var(--success))" : "hsl(var(--destructive))"}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
