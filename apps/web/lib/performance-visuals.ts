import type { StrategyPerformance } from "@/lib/api";

/** Deterministic hash for consistent synthetic curves per strategy. */
function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export type EquityPoint = { bar: number; equity: number };

/** Estimate annualized return from backtest metrics when total_return is unavailable. */
export function estimateReturn(performance?: StrategyPerformance | null): number | null {
  if (!performance || performance.trust_score == null) return null;
  const sharpe = performance.sharpe ?? 0;
  const maxDd = performance.max_drawdown ?? 0;
  const winRate = performance.win_rate ?? 0.5;
  return sharpe * 0.1 + (winRate - 0.5) * 0.25 - maxDd * 0.15;
}

export function formatReturnPct(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  const pct = value * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(digits)}%`;
}

export function returnTone(value: number | null | undefined): "positive" | "negative" | "neutral" {
  if (value == null || Math.abs(value) < 0.001) return "neutral";
  return value > 0 ? "positive" : "negative";
}

/** Build a plausible equity curve from summary metrics (for sparklines / hero charts). */
export function synthesizeEquityCurve(
  strategyId: string,
  performance?: StrategyPerformance | null,
  points = 36
): EquityPoint[] {
  if (!performance || performance.trust_score == null) return [];

  const seed = hashSeed(strategyId);
  const totalReturn = estimateReturn(performance) ?? 0;
  const maxDd = performance.max_drawdown ?? 0.1;
  const curve: EquityPoint[] = [{ bar: 0, equity: 100 }];

  let equity = 100;
  let peak = 100;

  for (let i = 1; i < points; i++) {
    const t = i / (points - 1);
    const drift = (totalReturn * 100) / points;
    const noise = (pseudoRandom(seed + i * 7) - 0.5) * maxDd * 8;
    const dip =
      t > 0.35 && t < 0.55 ? -maxDd * 100 * Math.sin(((t - 0.35) / 0.2) * Math.PI) * 0.6 : 0;

    equity = Math.max(70, equity + drift + noise + dip / points);
    peak = Math.max(peak, equity);
    if (peak - equity > maxDd * 100) equity = peak - maxDd * 100;

    curve.push({ bar: i, equity: Number(equity.toFixed(2)) });
  }

  const endTarget = 100 * (1 + totalReturn);
  const last = curve[curve.length - 1];
  if (last) last.equity = Number(endTarget.toFixed(2));

  return curve;
}

export function riskLevelWidth(level: string): number {
  switch (level.toLowerCase()) {
    case "low":
      return 33;
    case "medium":
      return 66;
    case "high":
      return 100;
    default:
      return 50;
  }
}

export function riskLevelTone(level: string): "success" | "warning" | "destructive" {
  switch (level.toLowerCase()) {
    case "low":
      return "success";
    case "medium":
      return "warning";
    case "high":
      return "destructive";
    default:
      return "warning";
  }
}
