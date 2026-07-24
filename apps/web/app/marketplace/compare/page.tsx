"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { GitCompare, Store } from "lucide-react";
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
import { PerformanceMetrics } from "@/components/marketplace/performance-metrics";
import { useAuth } from "@/contexts/auth-context";
import { api, type Strategy } from "@/lib/api";

const MAX_COMPARE = 4;

function pct(value: number | null | undefined, digits = 1) {
  if (value == null) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export default function CompareStrategiesPage() {
  const { token, isGuru } = useAuth();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listMarketplaceStrategies({ sort: "rating" });
      setStrategies(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load strategies");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const stored = sessionStorage.getItem("compare_strategy_ids");
    if (stored) {
      try {
        const ids = JSON.parse(stored) as string[];
        if (Array.isArray(ids)) setSelected(ids.slice(0, MAX_COMPARE));
      } catch {
        /* ignore */
      }
    }
  }, [load]);

  useEffect(() => {
    sessionStorage.setItem("compare_strategy_ids", JSON.stringify(selected));
  }, [selected]);

  const compared = useMemo(
    () => selected.map((id) => strategies.find((s) => s.id === id)).filter(Boolean) as Strategy[],
    [selected, strategies]
  );

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
  }

  return (
    <AppShell signedIn={Boolean(token)} showGuru={isGuru}>
      <PageHeader
        title="Compare strategies"
        description="Select up to 4 published strategies and compare returns, drawdown, win rate, risk, guru, price, and subscribers side-by-side."
        actions={
          <Link href="/marketplace" className={buttonVariants({ variant: "secondary" })}>
            <Store className="h-4 w-4" aria-hidden />
            Marketplace
          </Link>
        }
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {loading ? (
        <LoadingScreen label="Loading strategies" />
      ) : (
        <>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitCompare className="h-4 w-4" aria-hidden />
                Pick strategies ({selected.length}/{MAX_COMPARE})
              </CardTitle>
              <CardDescription>Click cards to add or remove from comparison.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {strategies.map((s) => {
                  const active = selected.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggle(s.id)}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        active
                          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                          : "border-border hover:border-primary/40"
                      }`}
                    >
                      <div className="font-medium line-clamp-1">{s.title}</div>
                      <GuruByline name={s.guru_name} className="mt-0.5" />
                      <div className="mt-1 text-xs text-muted-foreground">
                        {s.risk_level} · ${Number(s.monthly_price).toFixed(0)}/mo
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {compared.length < 2 ? (
            <EmptyState
              icon={GitCompare}
              title="Select at least 2 strategies"
              description="Choose strategies from the list above to see a side-by-side comparison."
            />
          ) : (
            <>
              <Card className="mb-6 overflow-x-auto">
                <CardHeader>
                  <CardTitle>Comparison table</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <THead>
                      <TR>
                        <TH>Metric</TH>
                        {compared.map((s) => (
                          <TH key={s.id}>{s.title}</TH>
                        ))}
                      </TR>
                    </THead>
                    <TBody>
                      <TR>
                        <TH scope="row">Guru</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>{s.guru_name ?? "—"}</TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Risk level</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>
                            <Badge variant={statusBadgeVariant(s.risk_level)}>{s.risk_level}</Badge>
                          </TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Monthly price</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>${Number(s.monthly_price).toFixed(2)}</TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Subscribers</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>{s.subscriber_count}</TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Rating</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>
                            {s.avg_rating != null ? `★ ${s.avg_rating}` : "—"}
                          </TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Return (backtest)</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>
                            {s.performance?.sharpe != null
                              ? `Sharpe ${s.performance.sharpe.toFixed(2)}`
                              : "—"}
                          </TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Max drawdown</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>{pct(s.performance?.max_drawdown)}</TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Win rate</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>{pct(s.performance?.win_rate)}</TD>
                        ))}
                      </TR>
                      <TR>
                        <TH scope="row">Trust score</TH>
                        {compared.map((s) => (
                          <TD key={s.id}>
                            {s.performance?.trust_score?.toFixed(1) ?? "—"}
                          </TD>
                        ))}
                      </TR>
                    </TBody>
                  </Table>
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {compared.map((s) => (
                  <Card key={s.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base line-clamp-2">{s.title}</CardTitle>
                      <GuruByline name={s.guru_name} />
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <PerformanceMetrics performance={s.performance} compact />
                      <Link
                        href={`/marketplace/${s.id}`}
                        className={buttonVariants({ variant: "secondary", size: "sm" })}
                      >
                        View strategy
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
