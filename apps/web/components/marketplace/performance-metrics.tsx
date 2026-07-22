import { Badge } from "@/components/ui/badge";
import type { StrategyPerformance } from "@/lib/api";

export function PerformanceMetrics({
  performance,
  compact = false,
}: {
  performance?: StrategyPerformance | null;
  compact?: boolean;
}) {
  if (!performance || performance.trust_score == null) {
    return (
      <p className="text-xs text-muted-foreground">Performance metrics pending backtest</p>
    );
  }

  const items = [
    { label: "Trust", value: performance.trust_score?.toFixed(0) },
    { label: "Sharpe", value: performance.sharpe?.toFixed(2) },
    { label: "Max DD", value: performance.max_drawdown != null ? `${(performance.max_drawdown * 100).toFixed(1)}%` : "—" },
    { label: "Win rate", value: performance.win_rate != null ? `${(performance.win_rate * 100).toFixed(0)}%` : "—" },
  ];

  if (compact) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <Badge key={item.label} variant="outline" className="text-[10px] font-normal">
            {item.label} {item.value}
          </Badge>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-md border border-border bg-muted/30 px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
          <p className="text-sm font-semibold">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
