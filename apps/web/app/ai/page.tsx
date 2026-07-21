"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Brain,
  LineChart,
  Search,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EquityChart } from "@/components/charts/equity-chart";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import {
  api,
  type AiAnomalyFlag,
  type AiAnomalyResult,
  type AiBacktestResult,
  type AiJob,
  type AiRecommendResult,
  type AiScoreResult,
  type MarketDataProvider,
  type MarketQuote,
  type Strategy,
} from "@/lib/api";

export default function AiPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [myStrategies, setMyStrategies] = useState<Strategy[]>([]);
  const [scoreStrategyId, setScoreStrategyId] = useState("");
  const [scoreResult, setScoreResult] = useState<AiScoreResult | null>(null);
  const [backtest, setBacktest] = useState<AiBacktestResult | null>(null);
  const [days, setDays] = useState(90);
  const [symbol, setSymbol] = useState("AAPL");
  const [scoreSymbol, setScoreSymbol] = useState("AAPL");
  const [provider, setProvider] = useState("");
  const [providers, setProviders] = useState<MarketDataProvider[]>([]);
  const [quote, setQuote] = useState<MarketQuote | null>(null);
  const [riskTolerance, setRiskTolerance] = useState("medium");
  const [recs, setRecs] = useState<AiRecommendResult | null>(null);
  const [anomaly, setAnomaly] = useState<AiAnomalyResult | null>(null);
  const [flags, setFlags] = useState<AiAnomalyFlag[]>([]);
  const [jobs, setJobs] = useState<AiJob[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async (authToken: string, guru: boolean) => {
    const [listed, jobList, flagList, provList] = await Promise.all([
      api.listMarketplaceStrategies({ sort: "newest" }),
      api.listAiJobs(authToken),
      api.listAnomalyFlags(authToken),
      api.listMarketDataProviders(authToken),
    ]);
    setStrategies(listed);
    setJobs(jobList);
    setFlags(flagList);
    setProviders(provList);
    let mine: Strategy[] = [];
    if (guru) {
      mine = await api.listMyStrategies(authToken);
      setMyStrategies(mine);
    }
    setScoreStrategyId((prev) => {
      if (prev) return prev;
      if (mine[0]) return mine[0].id;
      if (listed[0]) return listed[0].id;
      return prev;
    });
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    const guru = user.roles.includes("GURU") || user.roles.includes("ADMIN");
    refresh(token, guru).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user]);

  async function runScore() {
    const authToken = getToken();
    if (!authToken || !scoreStrategyId) return;
    setBusy("score");
    setError(null);
    try {
      const result = await api.scoreStrategy(authToken, {
        strategy_id: scoreStrategyId,
        symbol: scoreSymbol,
        days,
        provider: provider || undefined,
        push_to_marketplace: true,
      });
      setScoreResult(result);
      await refresh(authToken, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Score failed");
    } finally {
      setBusy(null);
    }
  }

  async function runBacktest() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy("backtest");
    setError(null);
    try {
      const result = await api.runBacktest(authToken, {
        strategy_id: scoreStrategyId || undefined,
        symbol,
        days,
        provider: provider || undefined,
      });
      setBacktest(result);
      await refresh(authToken, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backtest failed");
    } finally {
      setBusy(null);
    }
  }

  async function fetchQuote() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy("quote");
    setError(null);
    try {
      const q = await api.getMarketQuote(authToken, symbol, provider || undefined);
      setQuote(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quote failed");
    } finally {
      setBusy(null);
    }
  }

  async function runRecommend() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy("recommend");
    setError(null);
    try {
      const result = await api.recommendStrategies(authToken, {
        risk_tolerance: riskTolerance,
        limit: 5,
      });
      setRecs(result);
      await refresh(authToken, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recommend failed");
    } finally {
      setBusy(null);
    }
  }

  async function runAnomaly() {
    const authToken = getToken();
    if (!authToken || !user) return;
    setBusy("anomaly");
    setError(null);
    try {
      const result = await api.checkAnomalies(authToken, {
        user_id: user.id,
        recent_order_notional: [1200, 1500, 1800, 22000],
        order_count_1h: 22,
        failed_risk_checks_1h: 6,
      });
      setAnomaly(result);
      await refresh(authToken, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anomaly check failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading AI lab" />
      </AppShell>
    );
  }

  const scoreOptions = myStrategies.length > 0 ? myStrategies : strategies.slice(0, 20);

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="AI / Analytics"
        description="Score strategies into marketplace trust scores, run simple backtests, get recommendations, and flag anomalous trading patterns."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LineChart className="h-5 w-5 text-primary" aria-hidden />
            Market data
          </CardTitle>
          <CardDescription>
            Add API keys to <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code> (see
            README). Providers auto-failover if one is down.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="space-y-1 text-sm text-muted-foreground">
            {providers.map((p) => (
              <li key={p.id}>
                {p.name} — {p.configured ? "configured" : "not configured"}
                {p.docs_url ? (
                  <>
                    {" "}
                    ·{" "}
                    <a
                      href={p.docs_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      get key
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
            <Field label="Symbol">
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                className="w-24"
              />
            </Field>
            <Field label="Provider">
              <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
                <option value="">Auto (failover)</option>
                <option value="finnhub">Finnhub</option>
                <option value="alpha_vantage">Alpha Vantage</option>
                <option value="twelve_data">Twelve Data</option>
              </Select>
            </Field>
            <Button variant="secondary" type="button" onClick={fetchQuote} disabled={busy === "quote"}>
              {busy === "quote" ? "Fetching…" : "Get quote"}
            </Button>
          </div>
          {quote && (
            <p className="text-sm">
              {quote.symbol} ${quote.price.toFixed(2)} via <strong>{quote.provider}</strong>
              {quote.change_pct != null ? ` (${quote.change_pct.toFixed(2)}%)` : ""}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            Strategy scoring
          </CardTitle>
          <CardDescription>
            Computes Sharpe, max drawdown, win rate, and trust score from live market returns for
            the symbol below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
            <Field label="Strategy" className="min-w-[16rem]">
              <Select
                value={scoreStrategyId}
                onChange={(e) => setScoreStrategyId(e.target.value)}
              >
                <option value="">Select strategy…</option>
                {scoreOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Score symbol">
              <Input
                value={scoreSymbol}
                onChange={(e) => setScoreSymbol(e.target.value.toUpperCase())}
                className="w-24"
              />
            </Field>
            <Button type="button" onClick={runScore} disabled={!scoreStrategyId || busy === "score"}>
              {busy === "score" ? "Scoring…" : "Score & push"}
            </Button>
          </div>
          {scoreResult && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Trust" value={scoreResult.trust_score} icon={Brain} />
              <StatCard label="Sharpe" value={scoreResult.sharpe} icon={BarChart3} />
              <StatCard
                label="Max DD"
                value={`${(scoreResult.max_drawdown * 100).toFixed(1)}%`}
              />
              <StatCard
                label="Win rate"
                value={`${(scoreResult.win_rate * 100).toFixed(0)}%`}
              />
              <StatCard
                label="Pushed"
                value={scoreResult.pushed_to_marketplace ? "Yes" : "No"}
              />
              {scoreResult.data_provider && (
                <StatCard label="Data" value={scoreResult.data_provider} />
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" aria-hidden />
            Backtest
          </CardTitle>
          <CardDescription>
            Runs on live daily bars from Finnhub / Alpha Vantage / Twelve Data only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
            <Field label="Symbol">
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                className="w-24"
              />
            </Field>
            <Field label="Days">
              <Input
                type="number"
                min={10}
                max={500}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="w-24"
              />
            </Field>
            <Button type="button" onClick={runBacktest} disabled={busy === "backtest"}>
              {busy === "backtest" ? "Running…" : "Run backtest"}
            </Button>
          </div>
          {backtest && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Return" value={`${backtest.total_return_pct}%`} />
                <StatCard
                  label="Ending equity"
                  value={`$${backtest.ending_equity.toLocaleString()}`}
                />
                <StatCard label="Trades" value={backtest.trades} />
                <StatCard
                  label="Max DD"
                  value={`${(backtest.max_drawdown * 100).toFixed(1)}%`}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Data: {backtest.data_provider} · {backtest.bars_used} bars
                {backtest.provider_errors?.length
                  ? ` · fallback: ${backtest.provider_errors.join("; ")}`
                  : ""}
              </p>
              <EquityChart
                data={backtest.equity_curve}
                xKey="day"
                yKey="equity"
                formatX={(v) => `Day ${v}`}
                formatY={(v) => `$${v.toLocaleString()}`}
                height={260}
                emptyTitle="No backtest curve"
                emptyDescription="Run a backtest to see equity over time."
              />
            </>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5 text-primary" aria-hidden />
            Recommendations
          </CardTitle>
          <CardDescription>
            Match published marketplace strategies to your risk tolerance and trust scores.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <Field label="Risk tolerance">
              <Select value={riskTolerance} onChange={(e) => setRiskTolerance(e.target.value)}>
                <option value="low">Low risk</option>
                <option value="medium">Medium risk</option>
                <option value="high">High risk</option>
              </Select>
            </Field>
            <Button type="button" onClick={runRecommend} disabled={busy === "recommend"}>
              {busy === "recommend" ? "Matching…" : "Get recommendations"}
            </Button>
          </div>
          {recs && recs.recommendations.length === 0 && (
            <EmptyState
              title="No published strategies"
              description="Publish one from the Guru console."
            />
          )}
          {recs && recs.recommendations.length > 0 && (
            <ul className="space-y-3">
              {recs.recommendations.map((r) => (
                <li key={r.strategy_id} className="rounded-lg border border-border p-4 text-sm">
                  <Link
                    href={`/marketplace/${r.strategy_id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {r.title}
                  </Link>
                  <span className="text-muted-foreground">
                    {" "}
                    · match {r.match_score}
                    {r.trust_score != null ? ` · trust ${r.trust_score}` : ""}
                  </span>
                  <p className="mt-1 text-muted-foreground">{r.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-primary" aria-hidden />
            Anomaly check
          </CardTitle>
          <CardDescription>
            Demo check with elevated order velocity and a notional spike — flags are stored for
            review.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button type="button" onClick={runAnomaly} disabled={busy === "anomaly"}>
            {busy === "anomaly" ? "Checking…" : "Run demo anomaly scan"}
          </Button>
          {anomaly && (
            <p className="text-sm">
              {anomaly.flagged
                ? `${anomaly.flags.length} flag(s) raised`
                : "No anomalies detected"}
            </p>
          )}
          {flags.length > 0 && (
            <ul className="space-y-2 text-sm">
              {flags.slice(0, 10).map((f) => (
                <li key={f.id} className="rounded-md border border-border px-3 py-2">
                  <Badge variant={statusBadgeVariant(f.severity)} className="mr-2">
                    {f.severity}
                  </Badge>
                  {f.code}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" aria-hidden />
            Recent jobs
          </CardTitle>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <EmptyState title="No analytics jobs yet" />
          ) : (
            <ul className="space-y-2 text-sm">
              {jobs.slice(0, 12).map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2">
                  <span>{j.job_type}</span>
                  <Badge variant={statusBadgeVariant(j.status)}>{j.status}</Badge>
                  <span className="text-muted-foreground">
                    {new Date(j.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
