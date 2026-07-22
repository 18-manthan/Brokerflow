import type { MarketBar, SignalSummary } from "@/lib/api";
import { momentum, rsi, sma } from "@/lib/indicators";

export type StrategyChartPoint = {
  date: string;
  close: number;
  fastMa?: number | null;
  slowMa?: number | null;
  rsi?: number | null;
  mom?: number | null;
  buyMarker?: number | null;
  sellMarker?: number | null;
};

export type StrategyOverlayMeta = {
  kind: "rsi" | "ma" | "momentum" | "none";
  rsiPeriod?: number;
  buyBelow?: number;
  sellAbove?: number;
  fastPeriod?: number;
  slowPeriod?: number;
  lookbackDays?: number;
  entryReturn?: number;
  exitReturn?: number;
};

function dateKey(iso: string) {
  return iso.slice(0, 10);
}

function mapSignalsToMarkers(
  points: StrategyChartPoint[],
  signals: SignalSummary[]
): StrategyChartPoint[] {
  const result = points.map((p) => ({ ...p }));
  const indexByDate = new Map(result.map((p, i) => [p.date, i]));

  for (const sig of signals) {
    const d = dateKey(sig.created_at);
    let idx = indexByDate.get(d);
    if (idx === undefined) {
      const anchor = result[result.length - 1]?.close ?? 0;
      result.push({
        date: d,
        close: anchor,
        buyMarker: sig.side === "buy" ? anchor : null,
        sellMarker: sig.side === "sell" ? anchor : null,
      });
      indexByDate.set(d, result.length - 1);
      continue;
    }
    if (sig.side === "buy") result[idx].buyMarker = result[idx].close;
    else result[idx].sellMarker = result[idx].close;
  }

  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export function overlayMeta(
  templateId?: string | null,
  config?: Record<string, unknown>
): StrategyOverlayMeta {
  const c = config ?? {};
  if (templateId === "rsi_mean_reversion") {
    return {
      kind: "rsi",
      rsiPeriod: Number(c.rsi_period ?? 14),
      buyBelow: Number(c.buy_below ?? 30),
      sellAbove: Number(c.sell_above ?? 55),
    };
  }
  if (templateId === "ma_crossover") {
    return {
      kind: "ma",
      fastPeriod: Number(c.fast_period ?? 50),
      slowPeriod: Number(c.slow_period ?? 200),
    };
  }
  if (templateId === "momentum_basket") {
    return {
      kind: "momentum",
      lookbackDays: Number(c.lookback_days ?? 20),
      entryReturn: Number(c.entry_return ?? 0.03),
      exitReturn: Number(c.exit_return ?? -0.02),
    };
  }
  return { kind: "none" };
}

export function buildStrategyChartSeries(
  bars: MarketBar[],
  templateId?: string | null,
  config?: Record<string, unknown>,
  signals: SignalSummary[] = []
): { points: StrategyChartPoint[]; meta: StrategyOverlayMeta } {
  const meta = overlayMeta(templateId, config);
  const closes = bars.map((b) => b.close);

  let points: StrategyChartPoint[] = bars.map((b, i) => ({
    date: b.date,
    close: b.close,
  }));

  if (meta.kind === "ma") {
    const fast = sma(closes, meta.fastPeriod ?? 50);
    const slow = sma(closes, meta.slowPeriod ?? 200);
    points = points.map((p, i) => ({
      ...p,
      fastMa: fast[i],
      slowMa: slow[i],
    }));
  }

  if (meta.kind === "rsi") {
    const rsiVals = rsi(closes, meta.rsiPeriod ?? 14);
    points = points.map((p, i) => ({ ...p, rsi: rsiVals[i] }));
  }

  if (meta.kind === "momentum") {
    const mom = momentum(closes, meta.lookbackDays ?? 20);
    points = points.map((p, i) => ({ ...p, mom: mom[i] }));
  }

  points = mapSignalsToMarkers(points, signals);
  return { points, meta };
}
