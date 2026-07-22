"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type SignalSummary } from "@/lib/api";

const POLL_MS = 30_000;

export function useStrategySignals(strategyId: string | null | undefined) {
  const [signals, setSignals] = useState<SignalSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!strategyId) {
      setSignals([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listStrategySignals(strategyId);
      setSignals(list);
    } catch {
      setSignals([]);
    } finally {
      setLoading(false);
    }
  }, [strategyId]);

  useEffect(() => {
    refresh();
    if (!strategyId) return;
    const id = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(id);
  }, [strategyId, refresh]);

  return { signals, loading, refresh };
}
