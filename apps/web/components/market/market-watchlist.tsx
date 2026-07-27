"use client";

import { useCallback, useEffect, useState } from "react";
import { TrendingUp } from "lucide-react";
import { MiniSparkline } from "@/components/charts/live-price-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useMarketStreamStatus } from "@/hooks/use-market-stream";
import { api, type MarketBar, type MarketQuote } from "@/lib/api";
import { marketStreamClient, type StreamQuoteMessage } from "@/lib/market-stream-client";
import { cn } from "@/lib/utils";

const BARS_REFRESH_MS = 120_000;
const BARS_FETCH_GAP_MS = 150;
const QUOTE_POLL_MS = 3_000;
const QUOTE_ERROR_HINT =
  "Add a market data API key or set MARKET_DATA_ALLOW_SYNTHETIC=true in .env for offline demo prices.";

type WatchItem = {
  symbol: string;
  quote: MarketQuote | null;
  bars: MarketBar[];
  error?: string;
};

export type MarketWatchlistProps = {
  token: string;
  symbols: string[];
  title?: string;
  description?: string;
};

export function MarketWatchlist({
  token,
  symbols,
  title = "Live market watchlist",
  description = "Real-time streaming quotes via WebSocket (Finnhub) or 3s poll fallback.",
}: MarketWatchlistProps) {
  const unique = [...new Set(symbols.map((s) => s.toUpperCase()).filter(Boolean))];
  const [items, setItems] = useState<WatchItem[]>(() =>
    unique.map((symbol) => ({ symbol, quote: null, bars: [] }))
  );
  const { connected, mode } = useMarketStreamStatus(token);

  const loadBars = useCallback(async () => {
    if (unique.length === 0) {
      setItems([]);
      return;
    }

    for (let i = 0; i < unique.length; i += 1) {
      const symbol = unique[i];
      try {
        const barRes = await api.getMarketBars(token, symbol, 30);
        setItems((prev) =>
          prev.map((item) =>
            item.symbol === symbol ? { ...item, bars: barRes.bars, error: undefined } : item
          )
        );
      } catch {
        // Bars power sparklines only; live prices come from the WebSocket stream.
      }
      if (i < unique.length - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, BARS_FETCH_GAP_MS));
      }
    }
  }, [token, unique.join(",")]);

  const loadQuotes = useCallback(async () => {
    if (unique.length === 0) return;
    for (let i = 0; i < unique.length; i += 1) {
      const symbol = unique[i];
      try {
        const quote = await api.getMarketQuote(token, symbol);
        setItems((prev) =>
          prev.map((item) =>
            item.symbol === symbol && !item.quote
              ? { ...item, quote, error: undefined }
              : item
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setItems((prev) =>
          prev.map((item) =>
            item.symbol === symbol && !item.quote
              ? {
                  ...item,
                  error:
                    message.includes("Live market data unavailable") || message.includes("Not Found")
                      ? `${message} ${QUOTE_ERROR_HINT}`
                      : message,
                }
              : item
          )
        );
      }
      if (i < unique.length - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, BARS_FETCH_GAP_MS));
      }
    }
  }, [token, unique.join(",")]);

  useEffect(() => {
    setItems(unique.map((symbol) => ({ symbol, quote: null, bars: [] })));
  }, [unique.join(",")]);

  useEffect(() => {
    loadBars();
    const id = window.setInterval(loadBars, BARS_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadBars]);

  useEffect(() => {
    loadQuotes();
    const id = window.setInterval(loadQuotes, QUOTE_POLL_MS);
    return () => window.clearInterval(id);
  }, [loadQuotes]);

  useEffect(() => {
    if (unique.length === 0) return;

    const applyQuote = (sym: string, q: StreamQuoteMessage) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.symbol !== sym) return item;
          const bars = [...item.bars];
          if (bars.length > 0) {
            const last = { ...bars[bars.length - 1] };
            last.close = q.price;
            bars[bars.length - 1] = last;
          }
          return {
            ...item,
            quote: {
              symbol: q.symbol,
              price: q.price,
              provider: q.provider,
              as_of: q.as_of,
              change_pct: q.change_pct,
            },
            bars,
            error: undefined,
          };
        })
      );
    };

    const unsubs = unique.map((sym) =>
      marketStreamClient.subscribe(
        sym,
        token,
        (q) => applyQuote(sym, q),
        (message) =>
          setItems((prev) =>
            prev.map((item) =>
              item.symbol === sym && !item.quote ? { ...item, error: message } : item
            )
          )
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [token, unique.join(",")]);

  if (unique.length === 0) {
    return null;
  }

  return (
    <Card className="mb-8">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" aria-hidden />
              {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={connected ? "success" : "outline"} className="font-normal">
              {connected ? (mode === "poll" ? "Poll stream" : "Live stream") : "Connecting…"}
            </Badge>
            {mode && (
              <Badge variant="secondary" className="font-normal text-xs">
                {mode === "finnhub_ws" ? "Finnhub WS" : mode}
              </Badge>
            )}
            <Badge variant="outline" className="font-normal">
              {unique.length} symbol{unique.length === 1 ? "" : "s"}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-border rounded-lg border border-border">
            {items.map((item) => {
              const ch = item.quote?.change_pct;
              const up = ch != null && ch >= 0;
              return (
                <div
                  key={item.symbol}
                  className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/30"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{item.symbol}</p>
                    {item.error ? (
                      <p className="text-xs text-destructive">{item.error}</p>
                    ) : item.quote ? (
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-lg font-medium tabular-nums transition-all duration-300">
                          ${item.quote.price.toFixed(2)}
                        </span>
                        {ch != null && (
                          <span
                            className={cn(
                              "text-sm font-medium tabular-nums",
                              up ? "text-emerald-600" : "text-red-600"
                            )}
                          >
                            {up ? "+" : ""}
                            {ch.toFixed(2)}%
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {connected ? "Waiting for quotes…" : "Connecting to market stream…"}
                      </p>
                    )}
                  </div>
                  <MiniSparkline
                    bars={item.bars}
                    positive={ch != null ? ch >= 0 : undefined}
                  />
                </div>
              );
            })}
          </div>
        {items.length === 0 && (
          <EmptyState title="No symbols" description="Add positions or subscriptions to populate the watchlist." />
        )}
      </CardContent>
    </Card>
  );
}
