"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Layers, TrendingUp } from "lucide-react";
import { MarketWatchlist } from "@/components/market/market-watchlist-lazy";
import { PnlChart, PnlHeadline } from "@/components/charts/pnl-chart-lazy";
import { ProfitJourneyBanner } from "@/components/marketplace/profit-journey-banner";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { aggregatePnlByStrategy } from "@/lib/aggregate-pnl";
import {
  api,
  type BrokerAccount,
  type BrokerInfo,
  type Position,
  type Strategy,
  type StrategyPnl,
} from "@/lib/api";
import { cn } from "@/lib/utils";

function DashboardContent() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [brokers, setBrokers] = useState<BrokerInfo[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [positionsByAccount, setPositionsByAccount] = useState<Record<string, Position[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSubs, setActiveSubs] = useState(0);
  const [watchSymbols, setWatchSymbols] = useState<string[]>(["SPY", "QQQ", "AAPL"]);
  const [subscribedStrategies, setSubscribedStrategies] = useState<Strategy[]>([]);
  const [strategyPnl, setStrategyPnl] = useState<StrategyPnl[]>([]);

  const refreshBrokerData = useCallback(async (authToken: string) => {
    const [brokerList, accountList] = await Promise.all([
      api.listBrokers(authToken),
      api.listBrokerAccounts(authToken),
    ]);
    setBrokers(brokerList);
    setAccounts(accountList);

    const posEntries = await Promise.all(
      accountList.map(async (acct) => {
        const positions = await api.getPositions(authToken, acct.id);
        return [acct.id, positions] as const;
      })
    );
    setPositionsByAccount(Object.fromEntries(posEntries));
  }, []);

  useEffect(() => {
    if (!token) return;
    refreshBrokerData(token)
      .then(async () => {
        try {
          const [subs, strategies, pnlRows] = await Promise.all([
            api.listMySubscriptions(token),
            api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
            api.listMyStrategyPnl(token).catch(() => [] as StrategyPnl[]),
          ]);
          setActiveSubs(subs.filter((s) => s.status === "active").length);
          setSubscribedStrategies(strategies);
          setStrategyPnl(pnlRows);
        } catch {
          setActiveSubs(0);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      });
  }, [token, refreshBrokerData]);

  useEffect(() => {
    const fromPositions = Object.values(positionsByAccount)
      .flat()
      .map((p) => p.symbol);
    const fromStrategies = subscribedStrategies
      .map((st) => {
        const sym = st.config?.symbol;
        return typeof sym === "string" ? sym : null;
      })
      .filter(Boolean) as string[];
    setWatchSymbols(
      [...new Set(["SPY", "QQQ", "AAPL", ...fromPositions, ...fromStrategies])].slice(0, 8)
    );
  }, [positionsByAccount, subscribedStrategies]);

  async function linkPaper() {
    if (!token) return;
    setBusy("link");
    setError(null);
    try {
      const redirectUri = `${window.location.origin}/brokers/callback`;
      const start = await api.startBrokerLink(token, {
        broker_id: "paper",
        redirect_uri: redirectUri,
      });
      localStorage.setItem("hft_link_broker", "paper");
      window.location.href = start.authorization_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start broker link");
    } finally {
      setBusy(null);
    }
  }

  async function syncAccount(accountId: string) {
    if (!token) return;
    setBusy(`sync-${accountId}`);
    setError(null);
    try {
      await api.syncBrokerAccount(token, accountId);
      await refreshBrokerData(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(null);
    }
  }

  async function unlinkAccount(accountId: string) {
    if (!token) return;
    setBusy(`unlink-${accountId}`);
    setError(null);
    try {
      await api.unlinkBrokerAccount(token, accountId);
      await refreshBrokerData(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unlink failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell signedIn>
        {error ? <Alert variant="destructive">{error}</Alert> : <LoadingScreen label="Loading dashboard" />}
      </AppShell>
    );
  }

  const openPositions = Object.values(positionsByAccount).reduce((n, list) => n + list.length, 0);
  const paperReady = brokers.some((b) => b.broker_id === "paper" && b.oauth_ready);
  const totalPnl = aggregatePnlByStrategy(strategyPnl).reduce(
    (sum, row) => sum + row.realized_pnl,
    0
  );

  const pnlTitleFor = (strategyId: string) =>
    subscribedStrategies.find((s) => s.id === strategyId)?.title ?? "Strategy";

  const modules = [
    {
      title: "Module 1 · Identity",
      description: `Signed in as ${user.full_name} (${user.email}) · ${user.roles.join(", ")}`,
      cta: <span className="text-sm text-muted-foreground">Done</span>,
    },
    {
      title: "Module 2 · Brokers",
      description:
        accounts.length === 0
          ? "No linked accounts yet — link paper trading to continue."
          : `${accounts.length} linked account${accounts.length === 1 ? "" : "s"} · sync & positions ready.`,
      cta:
        accounts.length === 0 ? (
          <Button type="button" size="sm" onClick={linkPaper} disabled={!paperReady || busy === "link"}>
            {busy === "link" ? "Starting…" : "Link paper"}
          </Button>
        ) : (
          <Link href="#broker-accounts" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
            Manage accounts
          </Link>
        ),
    },
    {
      title: "Module 3 · Marketplace",
      description: `Browse & subscribe to guru strategies${
        activeSubs > 0
          ? ` · ${activeSubs} active subscription${activeSubs === 1 ? "" : "s"}`
          : " · no active subscriptions yet"
      }.`,
      cta: (
        <Link href="/marketplace" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open marketplace
        </Link>
      ),
    },
    {
      title: "Module 4 · Orders",
      description: "Execution / OMS — view orders from strategy signals on your broker.",
      cta: (
        <Link href="/orders" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          View orders
        </Link>
      ),
    },
    {
      title: "Module 5 · Portfolio",
      description: "Aggregated balances, holdings, equity curve, and CSV report.",
      cta: (
        <Link href="/portfolio" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open portfolio
        </Link>
      ),
    },
    {
      title: "Module 6 · Risk",
      description: "Pre-trade limits, compliance ledger, breach alerts — gates execution orders.",
      cta: (
        <Link href="/risk" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Risk settings
        </Link>
      ),
    },
    {
      title: "Module 7 · Notifications",
      description: "In-app inbox, channel preferences, trade/risk alerts via console email/SMS/push.",
      cta: (
        <Link href="/notifications" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open alerts
        </Link>
      ),
    },
    {
      title: "Module 8 · Billing",
      description: "Subscription invoices, 20% platform commission, guru payouts (console payments).",
      cta: (
        <Link href="/billing" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open billing
        </Link>
      ),
    },
    {
      title: "Module 9 · AI / Analytics",
      description: "Strategy scoring & trust scores, backtests, recommendations, anomaly flags.",
      cta: (
        <Link href="/ai" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open AI lab
        </Link>
      ),
    },
    {
      title: "Module 10 · Admin",
      description: "Health dashboard, strategy moderation, dispute tickets, user suspend/verify.",
      cta: (
        <Link href="/admin" className={cn(buttonVariants({ variant: "link", size: "sm" }))}>
          Open admin
        </Link>
      ),
    },
  ];

  return (
    <AppShell showGuru={isGuru} showAdmin={Boolean(user?.roles.includes("ADMIN"))}>
      <PageHeader
        title={`Welcome, ${user.full_name}`}
        description={`${user.email} · ${user.roles.join(", ")}`}
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <StatCard label="Connected brokers" value={accounts.length} icon={Building2} />
        <StatCard label="Active strategies" value={activeSubs} icon={TrendingUp} />
        <StatCard label="Open positions" value={openPositions} icon={Layers} />
      </div>

      {(strategyPnl.length > 0 || activeSubs > 0) && (
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>P&L at a glance</CardTitle>
            <CardDescription>
              Profit from your subscribed strategies — updated from filled orders.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-3">
            <PnlHeadline total={totalPnl} />
            <div className="lg:col-span-2">
              {strategyPnl.length > 0 ? (
                <PnlChart
                  data={strategyPnl}
                  titleFor={pnlTitleFor}
                  variant="donut"
                  height={200}
                />
              ) : (
                <ProfitJourneyBanner variant="journey" title="Start your profit journey" />
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {token && (
        <MarketWatchlist
          token={token}
          symbols={watchSymbols}
          description="Real-time quotes from your market data provider. Includes your positions and subscribed strategy symbols."
        />
      )}

      {/* <Card className="mb-8" id="platform-status">
        <CardHeader>
          <CardTitle>Platform status</CardTitle>
          <CardDescription>Modules 1–10 are live — what&apos;s working on this platform right now.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {modules.map((mod) => (
            <div
              key={mod.title}
              className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{mod.title}</span>
                  <Badge variant="success">Working</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{mod.description}</p>
              </div>
              <div className="shrink-0">{mod.cta}</div>
            </div>
          ))}
        </CardContent>
      </Card> */}

      <Card id="broker-accounts">
        <CardHeader>
          <CardTitle>Broker accounts</CardTitle>
          <CardDescription>
            Link a brokerage via OAuth. Paper trading is available now; live brokers come next.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <Button onClick={linkPaper} disabled={!paperReady || busy === "link"}>
              {busy === "link" ? "Starting…" : "Link Paper Trading"}
            </Button>
          </div>

          {accounts.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No linked accounts yet"
              description="Link a paper trading account to start syncing balances and positions."
              action={
                <Button onClick={linkPaper} disabled={!paperReady || busy === "link"}>
                  {busy === "link" ? "Starting…" : "Link Paper Trading"}
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {accounts.map((acct) => (
                <Card key={acct.id}>
                  <CardContent className="space-y-4 pt-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-semibold">{acct.display_name || acct.broker_id}</p>
                        <p className="text-sm text-muted-foreground">
                          {acct.broker_id} · {acct.external_account_id} · {acct.status}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => syncAccount(acct.id)}
                          disabled={busy === `sync-${acct.id}`}
                        >
                          {busy === `sync-${acct.id}` ? "Syncing…" : "Sync"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => unlinkAccount(acct.id)}
                          disabled={busy === `unlink-${acct.id}`}
                        >
                          Unlink
                        </Button>
                      </div>
                    </div>

                    {acct.balance && (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <StatCard
                          label="Cash"
                          value={`${acct.balance.currency} ${acct.balance.cash.toLocaleString()}`}
                          className="p-4"
                        />
                        <StatCard
                          label="Buying power"
                          value={acct.balance.buying_power.toLocaleString()}
                          className="p-4"
                        />
                        <StatCard
                          label="Equity"
                          value={acct.balance.equity.toLocaleString()}
                          className="p-4"
                        />
                      </div>
                    )}

                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Positions
                      </p>
                      {(positionsByAccount[acct.id] ?? []).length === 0 ? (
                        <p className="text-sm text-muted-foreground">No open positions.</p>
                      ) : (
                        <ul className="space-y-2">
                          {(positionsByAccount[acct.id] ?? []).map((p) => (
                            <li
                              key={`${acct.id}-${p.symbol}`}
                              className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
                            >
                              <strong>{p.symbol}</strong> · {p.side} {p.quantity} @{" "}
                              {p.average_entry_price} · MV {p.market_value.toLocaleString()}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Coming soon
            </p>
            <div className="flex flex-wrap gap-2">
              {brokers
                .filter((b) => !b.oauth_ready)
                .map((b) => (
                  <Badge key={b.broker_id} variant="outline">
                    {b.display_name}
                  </Badge>
                ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading dashboard" />}>
      <DashboardContent />
    </Suspense>
  );
}
