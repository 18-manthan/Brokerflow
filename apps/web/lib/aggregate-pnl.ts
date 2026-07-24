import type { StrategyPnl } from "@/lib/api";

/** Merge duplicate strategy_id rows (e.g. per-account API rows) into one row per strategy. */
export function aggregatePnlByStrategy(data: StrategyPnl[]): StrategyPnl[] {
  const byId = new Map<string, StrategyPnl>();
  for (const row of data) {
    const existing = byId.get(row.strategy_id);
    if (!existing) {
      byId.set(row.strategy_id, { ...row });
      continue;
    }
    byId.set(row.strategy_id, {
      ...existing,
      trade_count: existing.trade_count + row.trade_count,
      filled_orders: existing.filled_orders + row.filled_orders,
      buy_notional: existing.buy_notional + row.buy_notional,
      sell_notional: existing.sell_notional + row.sell_notional,
      realized_pnl: existing.realized_pnl + row.realized_pnl,
      open_quantity: existing.open_quantity + row.open_quantity,
      pnl_this_month: (existing.pnl_this_month ?? 0) + (row.pnl_this_month ?? 0),
    });
  }
  return Array.from(byId.values());
}
