"use client";

import { useId, useMemo } from "react";
import { Activity, LineChart } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { useLiveMarket } from "@/hooks/use-live-market";
import { useStrategySignals } from "@/hooks/use-strategy-signals";
import { buildStrategyChartSeries } from "@/lib/strategy-chart";
import type { MarketBar } from "@/lib/api";
import { cn } from "@/lib/utils";

export type LivePriceChartProps = {
  symbol: string;
  token: string | null;
  title?: string;
  description?: string;
  height?: number;
  barDays?: number;
  className?: string;
  templateId?: string | null;
  config?: Record<string, unknown>;
  strategyId?: string | null;
};

function formatPrice(v: number) {
  return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDateTick(v: unknown) {
  const d = new Date(String(v));
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function LivePriceChart({
  symbol,
  token,
  title,
  description,
  height = 300,
  barDays = 90,
  className,
  templateId,
  config,
  strategyId,
}: LivePriceChartProps) {
  const { quote, bars, loading, error, lastUpdated, provider, streamConnected, streamMode } =
    useLiveMarket(symbol, token, {
    barDays,
  });
  const { signals } = useStrategySignals(strategyId);
  const gradientId = useId().replace(/:/g, "");

  const { points, meta } = useMemo(
    () => buildStrategyChartSeries(bars, templateId, config, signals),
    [bars, templateId, config, signals]
  );

  const buyDots = useMemo(
    () => points.filter((p) => p.buyMarker != null).map((p) => ({ date: p.date, y: p.buyMarker! })),
    [points]
  );
  const sellDots = useMemo(
    () => points.filter((p) => p.sellMarker != null).map((p) => ({ date: p.date, y: p.sellMarker! })),
    [points]
  );

  const changePct = quote?.change_pct;
  const isUp = changePct != null && changePct >= 0;
  const hasOverlays = meta.kind !== "none";
  const priceHeight = meta.kind === "rsi" || meta.kind === "momentum" ? Math.round(height * 0.62) : height;
  const subHeight = meta.kind === "rsi" || meta.kind === "momentum" ? Math.round(height * 0.32) : 0;

  if (!token) {
    return (
      <EmptyState
        icon={LineChart}
        title="Live market data"
        description="Sign in to view real-time price charts with strategy overlays."
      />
    );
  }

  if (loading && points.length < 2) {
    return <LoadingScreen label={`Loading ${symbol} market data`} />;
  }

  if (error && points.length < 2) {
    return (
      <EmptyState icon={LineChart} title="Market data unavailable" description={error} />
    );
  }

  const overlayLegend = (
    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
      {meta.kind === "ma" && (
        <>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-4 bg-amber-500" /> Fast MA ({meta.fastPeriod})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-4 bg-violet-500" /> Slow MA ({meta.slowPeriod})
          </span>
        </>
      )}
      {meta.kind === "rsi" && (
        <span>
          RSI({meta.rsiPeriod}) · buy &lt; {meta.buyBelow} · sell &gt; {meta.sellAbove}
        </span>
      )}
      {meta.kind === "momentum" && (
        <span>
          {meta.lookbackDays}d momentum · entry {(Number(meta.entryReturn) * 100).toFixed(1)}% · exit{" "}
          {(Number(meta.exitReturn) * 100).toFixed(1)}%
        </span>
      )}
      {signals.length > 0 && (
        <span>
          {signals.length} signal{signals.length === 1 ? "" : "s"} on chart
        </span>
      )}
    </div>
  );

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {title && <p className="text-sm font-medium text-muted-foreground">{title}</p>}
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight">{symbol}</span>
            {quote && (
              <span className="text-2xl font-semibold tabular-nums">${formatPrice(quote.price)}</span>
            )}
            {changePct != null && (
              <span
                className={cn(
                  "text-sm font-medium tabular-nums",
                  isUp ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )}
              >
                {isUp ? "+" : ""}
                {changePct.toFixed(2)}%
              </span>
            )}
          </div>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          {hasOverlays && <div className="mt-2">{overlayLegend}</div>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1 font-normal">
            <Activity className="h-3 w-3 animate-pulse text-emerald-500" aria-hidden />
            {streamConnected ? "Streaming" : "Live"}
          </Badge>
          {streamMode && (
            <Badge variant="secondary" className="font-normal text-xs">
              {streamMode === "finnhub_ws" ? "Finnhub WS" : streamMode}
            </Badge>
          )}
          {provider && !streamMode?.includes("finnhub") && (
            <Badge variant="secondary" className="font-normal text-xs">
              {provider}
            </Badge>
          )}
          {lastUpdated && (
            <span className="text-xs text-muted-foreground">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {points.length < 2 ? (
        <EmptyState icon={LineChart} title="Not enough history" description="Waiting for bar data…" />
      ) : (
        <>
          <div className="w-full" style={{ height: priceHeight }} role="img" aria-label={`${symbol} price chart`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={points} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={isUp ? "hsl(142 76% 36%)" : "hsl(var(--chart-line))"}
                      stopOpacity={0.35}
                    />
                    <stop offset="100%" stopColor="hsl(var(--chart-line))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.6)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDateTick}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                  hide={subHeight > 0}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tickFormatter={(v) => `$${Number(v).toFixed(0)}`}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "var(--radius)",
                    fontSize: 12,
                  }}
                  labelFormatter={(v) => new Date(String(v)).toLocaleDateString()}
                  formatter={(value, name) => {
                    const n = String(name);
                    if (value == null || value === "") return ["—", n];
                    if (n === "rsi") return [Number(value).toFixed(1), "RSI"];
                    if (n === "mom") return [`${(Number(value) * 100).toFixed(2)}%`, "Momentum"];
                    if (n.includes("Ma")) return [`$${formatPrice(Number(value))}`, n];
                    return [`$${formatPrice(Number(value))}`, "Close"];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="close"
                  stroke={isUp ? "hsl(142 76% 36%)" : "hsl(var(--chart-line))"}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  animationDuration={400}
                />
                {meta.kind === "ma" && (
                  <>
                    <Line
                      type="monotone"
                      dataKey="fastMa"
                      stroke="hsl(38 92% 50%)"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="slowMa"
                      stroke="hsl(262 83% 58%)"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                    />
                  </>
                )}
                {buyDots.map((d) => (
                  <ReferenceDot
                    key={`buy-${d.date}`}
                    x={d.date}
                    y={d.y}
                    r={5}
                    fill="hsl(142 76% 36%)"
                    stroke="hsl(var(--background))"
                    strokeWidth={2}
                  />
                ))}
                {sellDots.map((d) => (
                  <ReferenceDot
                    key={`sell-${d.date}`}
                    x={d.date}
                    y={d.y}
                    r={5}
                    fill="hsl(0 72% 51%)"
                    stroke="hsl(var(--background))"
                    strokeWidth={2}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {meta.kind === "rsi" && subHeight > 0 && (
            <div className="w-full" style={{ height: subHeight }} aria-hidden>
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                RSI ({meta.rsiPeriod})
              </p>
              <ResponsiveContainer width="100%" height="85%">
                <ComposedChart data={points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.4)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDateTick}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis domain={[0, 100]} ticks={[30, 50, 70]} width={40} tick={{ fontSize: 10 }} />
                  <ReferenceLine y={meta.buyBelow} stroke="hsl(142 76% 36%)" strokeDasharray="4 4" />
                  <ReferenceLine y={meta.sellAbove} stroke="hsl(0 72% 51%)" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="rsi" stroke="hsl(199 89% 48%)" dot={false} strokeWidth={1.5} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {meta.kind === "momentum" && subHeight > 0 && (
            <div className="w-full" style={{ height: subHeight }} aria-hidden>
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {meta.lookbackDays}-day momentum
              </p>
              <ResponsiveContainer width="100%" height="85%">
                <ComposedChart data={points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.4)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDateTick}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `${(Number(v) * 100).toFixed(0)}%`}
                    width={44}
                    tick={{ fontSize: 10 }}
                  />
                  <ReferenceLine y={meta.entryReturn} stroke="hsl(142 76% 36%)" strokeDasharray="4 4" />
                  <ReferenceLine y={meta.exitReturn} stroke="hsl(0 72% 51%)" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="mom" stroke="hsl(199 89% 48%)" dot={false} strokeWidth={1.5} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {(buyDots.length > 0 || sellDots.length > 0) && (
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Buy signal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Sell signal
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Compact sparkline for watchlist rows */
export function MiniSparkline({ bars, positive }: { bars: MarketBar[]; positive?: boolean }) {
  const gradientId = useId().replace(/:/g, "");
  const data = useMemo(() => bars.slice(-30).map((b) => ({ close: b.close })), [bars]);

  if (data.length < 2) return <div className="h-10 w-24 rounded bg-muted/40" />;

  const up = positive ?? data[data.length - 1].close >= data[0].close;

  return (
    <div className="h-10 w-24" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={up ? "hsl(142 76% 36%)" : "hsl(0 72% 51%)"} stopOpacity={0.4} />
              <stop offset="100%" stopColor={up ? "hsl(142 76% 36%)" : "hsl(0 72% 51%)"} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="close"
            stroke={up ? "hsl(142 76% 36%)" : "hsl(0 72% 51%)"}
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            animationDuration={300}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
