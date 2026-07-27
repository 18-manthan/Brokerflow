"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Radio } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { api, type PendingSignal, type Strategy, type Subscription } from "@/lib/api";

export default function PendingSignalsPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const { refresh: refreshUnread } = useUnreadNotifications();
  const [pending, setPending] = useState<PendingSignal[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (authToken: string) => {
    const [list, marketplace, subs] = await Promise.all([
      api.listPendingSignals(authToken),
      api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
      api.listMySubscriptions(authToken).catch(() => [] as Subscription[]),
    ]);
    setPending(list);
    setStrategies(marketplace);
    setSubscriptions(subs);
  }, []);

  useEffect(() => {
    if (!token) return;
    load(token).catch(() => setError("Failed to load pending signals"));
  }, [token, load]);

  const titleFor = (strategyId: string) =>
    strategies.find((s) => s.id === strategyId)?.title ?? strategyId.slice(0, 8);

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  const hasAutoSubscriptions =
    activeSubs.length > 0 &&
    activeSubs.every((s) => (s.signal_mode ?? "auto") === "auto");

  async function approve(id: string) {
    if (!token) return;
    setBusy(id);
    setError(null);
    try {
      await api.approvePendingSignal(token, id);
      await load(token);
      refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(null);
    }
  }

  async function skip(id: string) {
    if (!token) return;
    setBusy(`skip-${id}`);
    setError(null);
    try {
      await api.skipPendingSignal(token, id);
      await load(token);
      refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Skip failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading pending signals" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="Pending signals"
        description="Signals waiting for your approval before orders are sent to your broker."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-amber-500" aria-hidden />
            Awaiting approval
          </CardTitle>
          <CardDescription>
            Set signal mode to &quot;Approve each signal&quot; on a subscription to queue signals here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <EmptyState
              title="No pending signals"
              description={
                hasAutoSubscriptions
                  ? "Your subscriptions use Auto mode — signals execute immediately. Switch to Approve in Subscriptions → Settings."
                  : "When a guru emits a signal on an approve-mode subscription, it appears here."
              }
              action={
                hasAutoSubscriptions ? (
                  <Link href="/subscriptions" className={buttonVariants({ variant: "default" })}>
                    Go to Subscriptions
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {pending.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{titleFor(p.strategy_id)}</span>
                      <Badge variant="outline">{p.symbol}</Badge>
                    </div>
                    <p className="text-sm">
                      {p.side.toUpperCase()} {p.quantity} · {p.order_type}
                      {p.signal_price != null && ` · signal @ ${p.signal_price}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={() => approve(p.id)}
                      disabled={busy === p.id}
                    >
                      {busy === p.id ? "Approving…" : "Approve"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => skip(p.id)}
                      disabled={busy === `skip-${p.id}`}
                    >
                      Skip
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
