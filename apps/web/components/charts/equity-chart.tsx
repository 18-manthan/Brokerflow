"use client";

import { useId, useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LineChart } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

type EquityChartProps = {
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
  formatX?: (value: unknown) => string;
  formatY?: (value: number) => string;
  height?: number;
  emptyTitle?: string;
  emptyDescription?: string;
};

export function EquityChart({
  data,
  xKey,
  yKey,
  formatX,
  formatY,
  height = 280,
  emptyTitle = "No chart data yet",
  emptyDescription = "Run a sync or backtest to populate the curve.",
}: EquityChartProps) {
  const gradientId = useId().replace(/:/g, "");
  const chartData = useMemo(
    () =>
      data.map((row) => ({
        ...row,
        [yKey]: Number(row[yKey]),
      })),
    [data, yKey]
  );

  if (chartData.length < 2) {
    return (
      <EmptyState icon={LineChart} title={emptyTitle} description={emptyDescription} />
    );
  }

  const formatValue =
    formatY ?? ((v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 }));

  return (
    <div className="w-full" style={{ height }} role="img" aria-label="Equity curve chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--chart-line))" stopOpacity={0.35} />
              <stop offset="100%" stopColor="hsl(var(--chart-line))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.6)" vertical={false} />
          <XAxis
            dataKey={xKey}
            tickFormatter={(v) => (formatX ? formatX(v) : String(v))}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(v) => formatValue(Number(v))}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip
            contentStyle={{
              background: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
              borderRadius: "var(--radius)",
              fontSize: 12,
              color: "hsl(var(--foreground))",
            }}
            labelFormatter={(v) => (formatX ? formatX(v) : String(v))}
            formatter={(value) => [formatValue(Number(value)), "Equity"]}
          />
          <Area
            type="monotone"
            dataKey={yKey}
            stroke="hsl(var(--chart-line))"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            animationDuration={600}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
