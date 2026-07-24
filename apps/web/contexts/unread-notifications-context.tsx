"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useAuth } from "@/contexts/auth-context";

const POLL_MS = 30_000;

type UnreadNotificationsValue = {
  unread: number;
  refresh: () => Promise<void>;
};

const UnreadNotificationsContext = createContext<UnreadNotificationsValue | null>(null);

function deferAfterPaint(fn: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(fn, { timeout: 2_000 });
    return;
  }
  window.setTimeout(fn, 0);
}

export function UnreadNotificationsProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const enabled = Boolean(token && user);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    const authToken = getToken();
    if (!authToken || !enabled) {
      setUnread(0);
      return;
    }
    try {
      const { unread: count } = await api.notificationUnreadCount(authToken);
      setUnread(count);
    } catch {
      // Keep nav usable if the count endpoint is unavailable.
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setUnread(0);
      return;
    }

    let cancelled = false;
    let intervalId: number | undefined;

    deferAfterPaint(() => {
      if (cancelled) return;
      void refresh();
      intervalId = window.setInterval(() => {
        void refresh();
      }, POLL_MS);
    });

    return () => {
      cancelled = true;
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, [refresh, enabled]);

  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);

  return (
    <UnreadNotificationsContext.Provider value={value}>
      {children}
    </UnreadNotificationsContext.Provider>
  );
}

export function useUnreadNotifications() {
  const ctx = useContext(UnreadNotificationsContext);
  if (!ctx) {
    throw new Error("useUnreadNotifications must be used within UnreadNotificationsProvider");
  }
  return ctx;
}
