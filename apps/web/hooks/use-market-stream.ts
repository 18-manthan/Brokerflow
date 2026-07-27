"use client";

import { useEffect, useState } from "react";
import {
  marketStreamClient,
  type StreamQuoteMessage,
} from "@/lib/market-stream-client";

export function useMarketStreamQuote(
  symbol: string,
  token: string | null,
  enabled = true
) {
  const [quote, setQuote] = useState<StreamQuoteMessage | null>(null);
  const [streamMode, setStreamMode] = useState<string | undefined>();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled || !token || !symbol) {
      setQuote(null);
      return;
    }
    const unsubStatus = marketStreamClient.subscribeStatus(({ connected: c, mode }) => {
      setConnected(c);
      setStreamMode(mode);
    });
    const unsubQuote = marketStreamClient.subscribe(symbol, token, (q) => {
      setQuote(q);
    });
    return () => {
      unsubQuote();
      unsubStatus();
    };
  }, [symbol, token, enabled]);

  return { quote, streamMode, connected };
}

export function useMarketStreamStatus(token: string | null) {
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState<string | undefined>();

  useEffect(() => {
    if (!token) return;
    marketStreamClient.connect(token);
    const unsub = marketStreamClient.subscribeStatus(({ connected: c, mode: m }) => {
      setConnected(c);
      setMode(m);
    });
    return () => {
      unsub();
    };
  }, [token]);

  return { connected, mode };
}
