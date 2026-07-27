import type { MarketQuote } from "@/lib/api";

export type StreamQuoteMessage = MarketQuote & { type?: "quote" };

export type StreamErrorMessage = {
  type: "error";
  symbol: string;
  message: string;
};

export type StreamHelloMessage = {
  type: "hello";
  mode: "finnhub_ws" | "poll" | string;
  poll_interval_ms?: number;
};

type QuoteListener = (quote: StreamQuoteMessage) => void;
type StatusListener = (status: { connected: boolean; mode?: string }) => void;

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

function wsBaseUrl() {
  return API_URL.replace(/^http/, "ws");
}

class MarketStreamClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private symbolRefCount = new Map<string, number>();
  private quoteListeners = new Map<string, Set<QuoteListener>>();
  private statusListeners = new Set<StatusListener>();
  private errorListeners = new Map<string, Set<(message: string) => void>>();
  private mode: string | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;

  /** Open the shared WebSocket (e.g. for status badges before symbol subscribe). */
  connect(token: string) {
    this.ensureConnection(token);
  }

  subscribeStatus(listener: StatusListener) {
    this.statusListeners.add(listener);
    listener({ connected: this.ws?.readyState === WebSocket.OPEN, mode: this.mode });
    return () => this.statusListeners.delete(listener);
  }

  private notifyStatus(connected: boolean) {
    for (const l of this.statusListeners) l({ connected, mode: this.mode });
  }

  private ensureConnection(token: string) {
    this.token = token;
    this.intentionalClose = false;
    if (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) {
      return;
    }
    const url = `${wsBaseUrl()}/api/v1/ai/market/ws?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.notifyStatus(true);
      for (const sym of this.symbolRefCount.keys()) {
        if ((this.symbolRefCount.get(sym) ?? 0) > 0) {
          ws.send(JSON.stringify({ action: "subscribe", symbols: [sym] }));
        }
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as
          StreamQuoteMessage | StreamHelloMessage | StreamErrorMessage;
        if (msg.type === "hello") {
          this.mode = msg.mode;
          this.notifyStatus(true);
          return;
        }
        if (msg.type === "error" && msg.symbol && "message" in msg) {
          const err = msg as StreamErrorMessage;
          const sym = err.symbol.toUpperCase();
          const listeners = this.errorListeners.get(sym);
          if (listeners) {
            for (const fn of listeners) fn(err.message);
          }
          return;
        }
        if (
          msg.type === "quote" ||
          ("price" in msg && msg.symbol && msg.price != null)
        ) {
          const quote = msg as StreamQuoteMessage;
          const sym = quote.symbol.toUpperCase();
          const listeners = this.quoteListeners.get(sym);
          if (listeners) {
            for (const fn of listeners) fn(quote);
          }
        }
      } catch {
        /* ignore malformed */
      }
    };

    ws.onclose = () => {
      this.notifyStatus(false);
      if (!this.intentionalClose && this.token && this.symbolRefCount.size > 0) {
        this.reconnectTimer = setTimeout(() => {
          if (this.token) this.ensureConnection(this.token);
        }, 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  subscribe(
    symbol: string,
    token: string,
    listener: QuoteListener,
    onError?: (message: string) => void
  ) {
    const sym = symbol.toUpperCase();
    this.ensureConnection(token);
    if (!this.quoteListeners.has(sym)) this.quoteListeners.set(sym, new Set());
    this.quoteListeners.get(sym)!.add(listener);
    if (onError) {
      if (!this.errorListeners.has(sym)) this.errorListeners.set(sym, new Set());
      this.errorListeners.get(sym)!.add(onError);
    }
    const count = (this.symbolRefCount.get(sym) ?? 0) + 1;
    this.symbolRefCount.set(sym, count);
    if (count === 1 && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: "subscribe", symbols: [sym] }));
    }
    return () => this.unsubscribe(sym, listener, onError);
  }

  private unsubscribe(symbol: string, listener: QuoteListener, onError?: (message: string) => void) {
    const sym = symbol.toUpperCase();
    this.quoteListeners.get(sym)?.delete(listener);
    if (onError) {
      this.errorListeners.get(sym)?.delete(onError);
      if (this.errorListeners.get(sym)?.size === 0) this.errorListeners.delete(sym);
    }
    const next = (this.symbolRefCount.get(sym) ?? 1) - 1;
    if (next <= 0) {
      this.symbolRefCount.delete(sym);
      this.quoteListeners.delete(sym);
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ action: "unsubscribe", symbols: [sym] }));
      }
    } else {
      this.symbolRefCount.set(sym, next);
    }
    if (this.symbolRefCount.size === 0) {
      this.disconnect();
    }
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
    this.token = null;
    this.notifyStatus(false);
  }
}

export const marketStreamClient = new MarketStreamClient();
