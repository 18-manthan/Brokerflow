"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StrategyPnl } from "@/lib/api";
import { aggregatePnlByStrategy } from "@/lib/aggregate-pnl";
import { cn } from "@/lib/utils";

const CHART_COLORS = [
  "hsl(var(--chart-line))",
  "hsl(152 69% 31%)",
  "hsl(38 92% 50%)",
  "hsl(234 89% 68%)",
  "hsl(0 72% 51%)",
];

type ChartRow = {
  strategyId: string;
  name: string;
  signed: number;
  magnitude: number;
  month: number;
};

type PnlChartProps = {
  data: StrategyPnl[];
  titleFor: (strategyId: string) => string;
  variant?: "donut" | "bar";
  className?: string;
  height?: number;
};

const tooltipStyle = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: "var(--radius)",
  fontSize: 12,
};

function formatSignedPnl(value: number) {
  const prefix = value >= 0 ? "+" : "";
  return `${prefix}$${value.toFixed(2)}`;
}

function segmentColor(signed: number, index: number) {
  if (signed < 0) return "hsl(var(--destructive))";
  return CHART_COLORS[index % CHART_COLORS.length];
}

export function PnlChart({
  data,
  titleFor,
  variant = "donut",
  className,
  height = 220,
}: PnlChartProps) {
  const chartData = useMemo<ChartRow[]>(
    () =>
      aggregatePnlByStrategy(data)
        .filter((d) => d.realized_pnl !== 0 || (d.pnl_this_month ?? 0) !== 0)
        .map((d) => ({
          strategyId: d.strategy_id,
          name: titleFor(d.strategy_id),
          signed: d.realized_pnl,
          magnitude: Math.abs(d.realized_pnl),
          month: d.pnl_this_month ?? 0,
        })),
    [data, titleFor]
  );

  if (chartData.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        No P&L data yet — trades will appear here after your first fills.
      </p>
    );
  }

  const renderSignedTooltip = (
    value: unknown,
    _name: unknown,
    item: unknown
  ) => {
    const row = (item as { payload?: ChartRow }).payload;
    const numeric = Array.isArray(value) ? Number(value[0]) : Number(value ?? 0);
    return [formatSignedPnl(row?.signed ?? numeric), "P&L"] as [string, string];
  };

  return (
    <div className={cn("w-full", className)} role="img" aria-label="P&L by strategy">
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          {variant === "donut" ? (
            <PieChart>
              <Pie
                data={chartData}
                dataKey="magnitude"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="55%"
                outerRadius="80%"
                paddingAngle={2}
              >
                {chartData.map((entry, i) => (
                  <Cell key={entry.strategyId} fill={segmentColor(entry.signed, i)} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={renderSignedTooltip} />
            </PieChart>
          ) : (
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                interval={0}
                height={48}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(value) => `$${value}`}
              />
              <ReferenceLine y={0} stroke="hsl(var(--border))" />
              <Tooltip contentStyle={tooltipStyle} formatter={renderSignedTooltip} />
              <Bar dataKey="signed" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={entry.strategyId} fill={segmentColor(entry.signed, i)} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {chartData.map((entry, i) => (
          <li
            key={entry.strategyId}
            className={cn(
              "flex items-center gap-1.5",
              entry.signed >= 0 ? "text-success" : "text-destructive"
            )}
          >
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: segmentColor(entry.signed, i) }}
              aria-hidden
            />
            <span className="font-medium text-foreground">{entry.name}</span>
            <span className="tabular-nums">{formatSignedPnl(entry.signed)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PnlHeadline({
  total,
  label = "Total realized P&L",
  className,
}: {
  total: number;
  label?: string;
  className?: string;
}) {
  const positive = total >= 0;
  return (
    <div className={cn("text-center sm:text-left", className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-3xl font-bold tabular-nums tracking-tight sm:text-4xl",
          positive ? "text-success" : "text-destructive"
        )}
      >
        {positive ? "+" : ""}${total.toFixed(2)}
      </p>
    </div>
  );
}
