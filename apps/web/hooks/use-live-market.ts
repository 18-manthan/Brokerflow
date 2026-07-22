"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketStreamQuote } from "@/hooks/use-market-stream";
import { api, type MarketBar, type MarketQuote } from "@/lib/api";

export type LiveMarketState = {
  quote: MarketQuote | null;
  bars: MarketBar[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  provider: string | null;
  streamConnected: boolean;
  streamMode?: string;
};

const DEFAULT_QUOTE_MS = 12_000;
const DEFAULT_BARS_MS = 120_000;

function applyQuoteToBars(bars: MarketBar[], price: number): MarketBar[] {
  if (bars.length === 0) return bars;
  const last = { ...bars[bars.length - 1] };
  last.close = price;
  last.high = Math.max(last.high, price);
  last.low = Math.min(last.low, price);
  return [...bars.slice(0, -1), last];
}

export function useLiveMarket(
  symbol: string,
  token: string | null,
  options?: { quoteIntervalMs?: number; barsIntervalMs?: number; barDays?: number; enabled?: boolean }
) {
  const enabled = options?.enabled !== false && Boolean(token) && Boolean(symbol);
  const quoteIntervalMs = options?.quoteIntervalMs ?? DEFAULT_QUOTE_MS;
  const barsIntervalMs = options?.barsIntervalMs ?? DEFAULT_BARS_MS;
  const barDays = options?.barDays ?? 90;

  const [state, setState] = useState<LiveMarketState>({
    quote: null,
    bars: [],
    loading: true,
    error: null,
    lastUpdated: null,
    provider: null,
    streamConnected: false,
    streamMode: undefined,
  });

  const barsRef = useRef<MarketBar[]>([]);
  const { quote: streamQuote, streamMode, connected } = useMarketStreamQuote(
    symbol,
    token,
    enabled
  );

  const fetchBars = useCallback(async () => {
    if (!token || !symbol) return;
    const res = await api.getMarketBars(token, symbol, barDays);
    barsRef.current = res.bars;
    setState((prev) => ({
      ...prev,
      bars: res.bars,
      provider: prev.provider ?? res.provider,
      loading: false,
      error: null,
    }));
  }, [token, symbol, barDays]);

  const fetchQuote = useCallback(async () => {
    if (!token || !symbol) return;
    try {
      const quote = await api.getMarketQuote(token, symbol);
      const bars = applyQuoteToBars(barsRef.current, quote.price);
      barsRef.current = bars;
      setState((prev) => ({
        ...prev,
        quote,
        bars,
        loading: false,
        error: null,
        lastUpdated: new Date(),
        provider: quote.provider,
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load quote",
      }));
    }
  }, [token, symbol]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setState((prev) => ({ ...prev, loading: prev.bars.length === 0 }));
    try {
      await fetchBars();
      if (!connected) await fetchQuote();
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load market data",
      }));
    }
  }, [enabled, fetchBars, fetchQuote, connected]);

  useEffect(() => {
    if (!streamQuote) return;
    const quote: MarketQuote = {
      symbol: streamQuote.symbol,
      price: streamQuote.price,
      provider: streamQuote.provider,
      as_of: streamQuote.as_of,
      change_pct: streamQuote.change_pct,
    };
    const bars = applyQuoteToBars(barsRef.current, quote.price);
    barsRef.current = bars;
    setState((prev) => ({
      ...prev,
      quote,
      bars,
      loading: false,
      error: null,
      lastUpdated: new Date(),
      provider: quote.provider,
      streamConnected: connected,
      streamMode,
    }));
  }, [streamQuote, connected, streamMode]);

  useEffect(() => {
    setState((prev) => ({ ...prev, streamConnected: connected, streamMode }));
  }, [connected, streamMode]);

  useEffect(() => {
    if (!enabled) {
      setState({
        quote: null,
        bars: [],
        loading: false,
        error: token ? null : "Sign in to view live market data",
        lastUpdated: null,
        provider: null,
        streamConnected: false,
        streamMode: undefined,
      });
      barsRef.current = [];
      return;
    }

    refresh();
    const barsTimer = window.setInterval(fetchBars, barsIntervalMs);
    const quoteTimer = connected
      ? null
      : window.setInterval(fetchQuote, quoteIntervalMs);
    return () => {
      window.clearInterval(barsTimer);
      if (quoteTimer) window.clearInterval(quoteTimer);
    };
  }, [enabled, refresh, fetchQuote, fetchBars, quoteIntervalMs, barsIntervalMs, token, connected]);

  return { ...state, refresh };
}
