"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { GuruByline } from "@/components/marketplace/guru-byline";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { api, type Strategy, type StrategyPnl, type Subscription } from "@/lib/api";

export default function SubscriptionsPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pnl, setPnl] = useState<StrategyPnl[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (authToken: string) => {
    const [subscriptions, strategyPnl, marketplace] = await Promise.all([
      api.listMySubscriptions(authToken),
      api.listMyStrategyPnl(authToken).catch(() => [] as StrategyPnl[]),
      api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
    ]);
    setSubs(subscriptions);
    setPnl(strategyPnl);
    setStrategies(marketplace);
  }, []);

  useEffect(() => {
    if (!token) return;
    load(token).catch(() => setError("Failed to load subscriptions"));
  }, [token, load]);

  const pnlFor = (strategyId: string) => pnl.find((p) => p.strategy_id === strategyId);
  const titleFor = (strategyId: string, fallback?: string | null) =>
    fallback || strategies.find((s) => s.id === strategyId)?.title || "Strategy";
  const guruFor = (strategyId: string, fallback?: string | null) =>
    fallback || strategies.find((s) => s.id === strategyId)?.guru_name || null;

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading subscriptions" />
      </AppShell>
    );
  }

  const active = subs.filter((s) => s.status === "active");

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="My subscriptions"
        description="Strategies you follow — automated signals execute in your linked broker account."
        actions={
          <Link href="/marketplace" className={buttonVariants({ variant: "secondary" })}>
            Browse marketplace
          </Link>
        }
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Active subscriptions</CardTitle>
          <CardDescription>
            {active.length === 0
              ? "Subscribe to a strategy to receive automated trades."
              : `${active.length} active subscription${active.length === 1 ? "" : "s"}`}
        </CardDescription>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No active subscriptions"
              description="Link a broker on the dashboard, then subscribe from the marketplace."
            />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Strategy</TH>
                  <TH>Status</TH>
                  <TH>Since</TH>
                  <TH>Realized P&L</TH>
                  <TH>Trades</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {active.map((s) => {
                  const perf = pnlFor(s.strategy_id);
                  return (
                    <TR key={s.id}>
                      <TD>
                        <div className="font-medium">{titleFor(s.strategy_id, s.strategy_title)}</div>
                        <GuruByline name={guruFor(s.strategy_id, s.guru_name)} className="mt-0.5" />
                      </TD>
                      <TD>
                        <Badge variant={statusBadgeVariant(s.status)}>{s.status}</Badge>
                      </TD>
                      <TD className="text-muted-foreground">
                        {new Date(s.created_at).toLocaleDateString()}
                      </TD>
                      <TD className={perf && perf.realized_pnl >= 0 ? "text-emerald-600" : "text-red-600"}>
                        {perf ? `$${perf.realized_pnl.toFixed(2)}` : "—"}
                      </TD>
                      <TD>{perf?.trade_count ?? 0}</TD>
                      <TD>
                        <Link
                          href={`/marketplace/${s.strategy_id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          View
                        </Link>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {pnl.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Strategy P&L summary</CardTitle>
            <CardDescription>
              Attributed from filled execution orders per strategy. Sync portfolio after fills for full account view.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <THead>
                <TR>
                  <TH>Strategy</TH>
                  <TH>Buy notional</TH>
                  <TH>Sell notional</TH>
                  <TH>Realized P&L</TH>
                  <TH>Win rate</TH>
                </TR>
              </THead>
              <TBody>
                {pnl.map((row) => (
                  <TR key={row.strategy_id}>
                    <TD className="font-medium">{titleFor(row.strategy_id)}</TD>
                    <TD>${row.buy_notional.toFixed(2)}</TD>
                    <TD>${row.sell_notional.toFixed(2)}</TD>
                    <TD className={row.realized_pnl >= 0 ? "text-emerald-600" : "text-red-600"}>
                      ${row.realized_pnl.toFixed(2)}
                    </TD>
                    <TD>{(row.win_rate * 100).toFixed(0)}%</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
