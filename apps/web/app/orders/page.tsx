"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { api, type ExecutionOrder, type Strategy, type User } from "@/lib/api";
import { LOGIN_PATH } from "@/lib/auth";

export default function OrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<ExecutionOrder[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (authToken: string) => {
    const [list, marketplace] = await Promise.all([
      api.listMyOrders(authToken),
      api.listMarketplaceStrategies().catch(() => [] as Strategy[]),
    ]);
    setOrders(list);
    setStrategies(marketplace);
  }, []);

  const strategyTitle = (strategyId: string) =>
    strategies.find((s) => s.id === strategyId)?.title ?? strategyId.slice(0, 8);
  const strategyGuru = (strategyId: string) =>
    strategies.find((s) => s.id === strategyId)?.guru_name ?? null;

  useEffect(() => {
    const authToken = localStorage.getItem("hft_token");
    if (!authToken) {
      router.replace(LOGIN_PATH);
      return;
    }
    api
      .me(authToken)
      .then(async (me) => {
        setUser(me);
        await refresh(authToken);
      })
      .catch(() => {
        localStorage.removeItem("hft_token");
        router.replace(LOGIN_PATH);
      });
  }, [router, refresh]);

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

  if (!user) {
    return (
      <AppShell signedIn>
        <LoadingScreen label="Loading orders" />
      </AppShell>
    );
  }

  const isGuru = user.roles.some((r) => r === "GURU" || r === "ADMIN");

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
                  <TH>Symbol</TH>
                  <TH>Side / Qty</TH>
                  <TH>Status</TH>
                  <TH>Type</TH>
                  <TH>Fill</TH>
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
                    <TD className="font-medium">{o.symbol}</TD>
                    <TD>
                      {o.side.toUpperCase()} {o.quantity}
                    </TD>
                    <TD>
                      <Badge variant={statusBadgeVariant(o.status)}>{o.status}</Badge>
                    </TD>
                    <TD className="text-muted-foreground">{o.type}</TD>
                    <TD>
                      <div className="text-sm">
                        {o.average_fill_price != null ? `@ ${o.average_fill_price}` : "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        filled {o.filled_quantity}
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
