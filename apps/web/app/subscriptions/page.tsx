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
import { ExecutionModeBadge } from "@/components/marketplace/execution-mode-toggle";
import { ProfitJourneyBanner, ProfitJourneyTimeline } from "@/components/marketplace/profit-journey-banner";
import { PnlChart, PnlHeadline } from "@/components/charts/pnl-chart-lazy";
import { SubscriptionSettingsPanel } from "@/components/subscriptions/subscription-settings-panel";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { aggregatePnlByStrategy } from "@/lib/aggregate-pnl";
import { api, type BrokerAccount, type Strategy, type StrategyPnl, type Subscription } from "@/lib/api";

export default function SubscriptionsPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pnl, setPnl] = useState<StrategyPnl[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (authToken: string) => {
    const [subscriptions, strategyPnl, marketplace, brokerAccounts] = await Promise.all([
      api.listMySubscriptions(authToken),
      api.listMyStrategyPnl(authToken).catch(() => [] as StrategyPnl[]),
      api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
      api.listBrokerAccounts(authToken).catch(() => [] as BrokerAccount[]),
    ]);
    setSubs(subscriptions);
    setPnl(strategyPnl);
    setStrategies(marketplace);
    setAccounts(brokerAccounts);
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
  const aggregatedPnl = aggregatePnlByStrategy(pnl);
  const totalPnl = aggregatedPnl.reduce((sum, row) => sum + row.realized_pnl, 0);
  const totalMonthPnl = aggregatedPnl.reduce((sum, row) => sum + (row.pnl_this_month ?? 0), 0);

  const journeySteps = [
    {
      label: "Browse marketplace",
      done: true,
      date: "Completed",
    },
    {
      label: "Subscribe to strategies",
      done: active.length > 0,
      date: active.length > 0 ? `${active.length} active` : "Pending",
    },
    {
      label: "Link broker account",
      done: accounts.length > 0,
      date: accounts.length > 0 ? `${accounts.length} linked` : "Pending",
    },
    {
      label: "Earn from signals",
      done: pnl.some((row) => row.trade_count > 0),
      date: pnl.some((row) => row.trade_count > 0) ? "Trading" : "Awaiting fills",
    },
  ];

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

      {pnl.length > 0 && (
        <Card className="mb-6">
          <CardContent className="grid gap-6 pt-6 sm:grid-cols-2 lg:grid-cols-3">
            <PnlHeadline total={totalPnl} />
            <div className="sm:col-span-1 lg:col-span-2">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                P&L by strategy
              </p>
              <PnlChart data={pnl} titleFor={(id) => titleFor(id)} variant="donut" height={200} />
            </div>
            <div className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
              This month:{" "}
              <span className={totalMonthPnl >= 0 ? "font-semibold text-success" : "font-semibold text-destructive"}>
                {totalMonthPnl >= 0 ? "+" : ""}${totalMonthPnl.toFixed(2)}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <ProfitJourneyBanner variant="signals" className="lg:col-span-2" />
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Your profit journey</CardTitle>
            <CardDescription>Track your progress from browse to earn.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfitJourneyTimeline steps={journeySteps} />
          </CardContent>
        </Card>
      </div>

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
                  <TH>Mode</TH>
                  <TH>Signal</TH>
                  <TH>Status</TH>
                  <TH>Since</TH>
                  <TH>P&L (month)</TH>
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
                        <ExecutionModeBadge mode={s.execution_mode ?? "paper"} />
                      </TD>
                      <TD className="text-xs capitalize text-muted-foreground">
                        {(s.signal_mode ?? "auto").replace(/_/g, " ")}
                      </TD>
                      <TD>
                        <Badge variant={statusBadgeVariant(s.status)}>{s.status}</Badge>
                      </TD>
                      <TD className="text-muted-foreground">
                        {new Date(s.created_at).toLocaleDateString()}
                      </TD>
                      <TD className={perf && (perf.pnl_this_month ?? 0) >= 0 ? "text-emerald-600" : "text-red-600"}>
                        {perf?.pnl_this_month != null ? `$${perf.pnl_this_month.toFixed(2)}` : "—"}
                      </TD>
                      <TD className={perf && perf.realized_pnl >= 0 ? "text-emerald-600" : "text-red-600"}>
                        {perf ? `$${perf.realized_pnl.toFixed(2)}` : "—"}
                      </TD>
                      <TD>{perf?.trade_count ?? 0}</TD>
                      <TD className="space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
                        >
                          {expandedId === s.id ? "Hide" : "Settings"}
                        </Button>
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
          {token &&
            active
              .filter((s) => expandedId === s.id)
              .map((s) => (
                <div key={`settings-${s.id}`} className="mt-4">
                  <SubscriptionSettingsPanel
                    subscription={s}
                    accounts={accounts}
                    token={token}
                    onUpdated={() => token && load(token)}
                  />
                </div>
              ))}
        </CardContent>
      </Card>

      {pnl.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Live P&L attribution</CardTitle>
            <CardDescription>
              Per-strategy breakdown from filled execution orders — this month and all-time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <PnlChart data={pnl} titleFor={(id) => titleFor(id)} variant="bar" height={180} />
            <Table>
              <THead>
                <TR>
                  <TH>Strategy</TH>
                  <TH>This month</TH>
                  <TH>All-time P&L</TH>
                  <TH>Trades</TH>
                  <TH>Win rate</TH>
                  <TH>Buy notional</TH>
                  <TH>Sell notional</TH>
                </TR>
              </THead>
              <TBody>
                {aggregatedPnl.map((row) => (
                  <TR key={row.strategy_id}>
                    <TD className="font-medium">{titleFor(row.strategy_id)}</TD>
                    <TD className={(row.pnl_this_month ?? 0) >= 0 ? "text-emerald-600" : "text-red-600"}>
                      ${(row.pnl_this_month ?? 0).toFixed(2)}
                    </TD>
                    <TD className={row.realized_pnl >= 0 ? "text-emerald-600" : "text-red-600"}>
                      ${row.realized_pnl.toFixed(2)}
                    </TD>
                    <TD>{row.trade_count}</TD>
                    <TD>{(row.win_rate * 100).toFixed(0)}%</TD>
                    <TD>${row.buy_notional.toFixed(2)}</TD>
                    <TD>${row.sell_notional.toFixed(2)}</TD>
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
