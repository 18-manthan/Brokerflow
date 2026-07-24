"use client";

import { useCallback, useEffect, useState } from "react";
import { DollarSign, Download, RefreshCw, TrendingUp, Wallet } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EquityChart } from "@/components/charts/equity-chart-lazy";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import {
  api,
  type HoldingOut,
  type PerformanceResponse,
  type PortfolioOverview,
} from "@/lib/api";


export default function PortfolioPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [overview, setOverview] = useState<PortfolioOverview | null>(null);
  const [holdings, setHoldings] = useState<HoldingOut[]>([]);
  const [performance, setPerformance] = useState<PerformanceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (authToken: string) => {
    const [ov, holds, perf] = await Promise.all([
      api.getPortfolio(authToken),
      api.getPortfolioHoldings(authToken),
      api.getPortfolioPerformance(authToken),
    ]);
    setOverview(ov);
    setHoldings(holds);
    setPerformance(perf);
  }, []);

  useEffect(() => {
    if (!token) return;
    refresh(token).catch(() => {
      setError("Failed to load portfolio");
    });
  }, [token, refresh]);

  async function syncNow() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      await api.syncPortfolio(authToken);
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await api.downloadPortfolioReportCsv(authToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "portfolio-report.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading portfolio" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="Portfolio"
        description="Aggregated balances and holdings across linked broker accounts."
        actions={
          <>
            <Button onClick={syncNow} disabled={busy}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              {busy ? "Working…" : "Sync"}
            </Button>
            <Button variant="secondary" onClick={exportCsv} disabled={busy}>
              <Download className="h-4 w-4" aria-hidden />
              Export CSV
            </Button>
          </>
        }
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total equity"
          value={(overview?.total_equity ?? 0).toFixed(2)}
          icon={TrendingUp}
        />
        <StatCard label="Cash" value={(overview?.total_cash ?? 0).toFixed(2)} icon={Wallet} />
        <StatCard
          label="Unrealized P&L"
          value={(overview?.total_unrealized_pnl ?? 0).toFixed(2)}
          icon={DollarSign}
        />
        <StatCard label="Positions" value={overview?.position_count ?? 0} />
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Holdings</CardTitle>
          <CardDescription>Open positions across all linked accounts.</CardDescription>
        </CardHeader>
        <CardContent>
          {holdings.length === 0 ? (
            <EmptyState
              title="No holdings yet"
              description="Sync after a fill to populate holdings."
            />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Symbol</TH>
                  <TH>Side</TH>
                  <TH>Quantity</TH>
                  <TH>Avg entry</TH>
                  <TH>Market value</TH>
                  <TH>Unrealized P&L</TH>
                </TR>
              </THead>
              <TBody>
                {holdings.map((h) => (
                  <TR key={h.id}>
                    <TD className="font-medium">{h.symbol}</TD>
                    <TD className="uppercase">{h.side}</TD>
                    <TD>{h.quantity}</TD>
                    <TD>{h.average_entry.toFixed(2)}</TD>
                    <TD>{h.market_value.toFixed(2)}</TD>
                    <TD>{h.unrealized_pnl.toFixed(2)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Performance</CardTitle>
          {performance?.summary && performance.summary.point_count > 0 && (
            <CardDescription>
              Drawdown {performance.summary.drawdown.toFixed(2)} · Total P&L{" "}
              {performance.summary.pnl_total.toFixed(2)} · Points {performance.summary.point_count}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <EquityChart
            data={performance?.points ?? []}
            xKey="as_of"
            yKey="equity"
            formatX={(v) => new Date(String(v)).toLocaleDateString()}
            formatY={(v) => `$${v.toLocaleString()}`}
            emptyTitle="No performance points yet"
            emptyDescription="Sync to start the equity curve."
          />
        </CardContent>
      </Card>
    </AppShell>
  );
}
