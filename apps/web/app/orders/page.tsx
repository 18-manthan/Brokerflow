"use client";

import { useCallback, useEffect, useState } from "react";
import { ListOrdered, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { GuruByline } from "@/components/marketplace/guru-byline";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { api, type BrokerAccount, type ExecutionOrder, type Strategy } from "@/lib/api";

export default function OrdersPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [orders, setOrders] = useState<ExecutionOrder[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (authToken: string) => {
    const [list, marketplace, brokerAccounts] = await Promise.all([
      api.listMyOrders(authToken),
      api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
      api.listBrokerAccounts(authToken).catch(() => [] as BrokerAccount[]),
    ]);
    setOrders(list);
    setStrategies(marketplace);
    setAccounts(brokerAccounts);
  }, []);

  const brokerName = (accountId: string) => {
    const acct = accounts.find((a) => a.id === accountId);
    return acct ? acct.display_name || acct.broker_id : accountId.slice(0, 8);
  };

  const slippageBps = (o: ExecutionOrder) => {
    if (o.signal_price == null || o.average_fill_price == null || o.signal_price === 0) return null;
    return ((o.average_fill_price - o.signal_price) / o.signal_price) * 10000;
  };

  const brokerStats = accounts.map((acct) => {
    const acctOrders = orders.filter((o) => o.broker_account_id === acct.id);
    const filled = acctOrders.filter((o) => o.status === "filled").length;
    const failed = acctOrders.filter((o) => o.status === "rejected").length;
    const total = acctOrders.length;
    const withSlippage = acctOrders
      .map(slippageBps)
      .filter((v): v is number => v != null);
    const avgSlippage =
      withSlippage.length > 0
        ? withSlippage.reduce((a, b) => a + b, 0) / withSlippage.length
        : null;
    return {
      account: acct,
      total,
      filled,
      failed,
      successRate: total > 0 ? (filled / total) * 100 : null,
      avgSlippageBps: avgSlippage,
    };
  });

  const strategyTitle = (strategyId: string) =>
    strategies.find((s) => s.id === strategyId)?.title ?? strategyId.slice(0, 8);
  const strategyGuru = (strategyId: string) =>
    strategies.find((s) => s.id === strategyId)?.guru_name ?? null;

  useEffect(() => {
    if (!token) return;
    refresh(token).catch(() => {
      setError("Failed to load orders");
    });
  }, [token, refresh]);

  async function reload() {
    const authToken = localStorage.getItem("hft_token");
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <AppShell signedIn>
        <LoadingScreen label="Loading orders" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="My orders"
        description="Execution orders from strategy signals routed to your linked broker account."
        actions={
          <Button variant="secondary" onClick={reload} disabled={busy}>
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} aria-hidden />
            {busy ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {brokerStats.length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brokerStats.map(({ account, total, filled, failed, successRate, avgSlippageBps }) => (
            <Card key={account.id}>
              <CardContent className="pt-6">
                <p className="font-medium">{account.display_name || account.broker_id}</p>
                <p className="text-xs text-muted-foreground capitalize">{account.status}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Orders</dt>
                    <dd className="font-medium">{total}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Fill rate</dt>
                    <dd className="font-medium">
                      {successRate != null ? `${successRate.toFixed(0)}%` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Filled</dt>
                    <dd className="text-emerald-600">{filled}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Failed</dt>
                    <dd className="text-red-600">{failed}</dd>
                  </div>
                  {avgSlippageBps != null && (
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Avg slippage</dt>
                      <dd className="font-medium">{avgSlippageBps.toFixed(1)} bps</dd>
                    </div>
                  )}
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          {orders.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title="No execution orders yet"
              description="Subscribe to a strategy with a linked broker to start receiving automated orders."
            />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Strategy</TH>
                  <TH>Broker</TH>
                  <TH>Symbol</TH>
                  <TH>Side / Qty</TH>
                  <TH>Status</TH>
                  <TH>Fill / Slippage</TH>
                  <TH>Order IDs</TH>
                </TR>
              </THead>
              <TBody>
                {orders.map((o) => (
                  <TR key={o.id}>
                    <TD className="max-w-[180px]">
                      <div className="truncate text-sm font-medium" title={strategyTitle(o.strategy_id)}>
                        {strategyTitle(o.strategy_id)}
                      </div>
                      <GuruByline name={strategyGuru(o.strategy_id)} className="mt-0.5" />
                    </TD>
                    <TD className="text-sm text-muted-foreground">{brokerName(o.broker_account_id)}</TD>
                    <TD className="font-medium">{o.symbol}</TD>
                    <TD>
                      {o.side.toUpperCase()} {o.quantity}
                    </TD>
                    <TD>
                      <Badge variant={statusBadgeVariant(o.status)}>{o.status}</Badge>
                    </TD>
                    <TD>
                      <div className="text-sm">
                        {o.average_fill_price != null ? `@ ${o.average_fill_price}` : "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        filled {o.filled_quantity}
                        {slippageBps(o) != null && ` · ${slippageBps(o)!.toFixed(1)} bps`}
                      </div>
                    </TD>
                    <TD>
                      <div className="text-xs text-muted-foreground">
                        client {o.client_order_id}
                        {o.broker_order_id && (
                          <>
                            <br />
                            broker {o.broker_order_id}
                          </>
                        )}
                      </div>
                      {o.error_message && (
                        <Alert variant="destructive" className="mt-2 px-2 py-1 text-xs">
                          {o.error_message}
                        </Alert>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
