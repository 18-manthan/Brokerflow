"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/contexts/auth-context";
import { getToken, LOGIN_PATH } from "@/lib/auth";
import {
  api,
  type BrokerAccount,
  type Review,
  type Strategy,
  type Subscription,
} from "@/lib/api";
import { PerformanceMetrics } from "@/components/marketplace/performance-metrics";
import { GuruByline } from "@/components/marketplace/guru-byline";
import { ExecutionExplainer } from "@/components/marketplace/execution-explainer";
import {
  ProfitStepper,
  StrategyMetricsGrid,
} from "@/components/marketplace/strategy-detail-visuals";
import { ProfitJourneyBanner } from "@/components/marketplace/profit-journey-banner";
import { ReturnBadge, TrustIndicators } from "@/components/marketplace/strategy-visuals";
import { EquityChart } from "@/components/charts/equity-chart-lazy";
import { estimateReturn, synthesizeEquityCurve } from "@/lib/performance-visuals";
import type { ExecutionMode, SignalMode } from "@/lib/api";
import { LivePriceChart } from "@/components/charts/live-price-chart-lazy";

export default function StrategyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, token, isGuru } = useAuth();
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [brokerAccountId, setBrokerAccountId] = useState("");
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("paper");
  const [signalMode, setSignalMode] = useState<SignalMode>("auto");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const mySub = subscriptions.find(
    (s) => s.strategy_id === id && s.status === "active"
  );

  const strategySymbol =
    (typeof strategy?.config?.symbol === "string" && strategy.config.symbol) ||
    "SPY";

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, revs] = await Promise.all([
        api.getMarketplaceStrategy(id),
        api.listStrategyReviews(id),
      ]);
      setStrategy(s);
      setReviews(revs);

      const authToken = token ?? getToken();
      if (authToken) {
        const [subs, accts] = await Promise.all([
          api.listMySubscriptions(authToken),
          api.listBrokerAccounts(authToken).catch(() => [] as BrokerAccount[]),
        ]);
        setSubscriptions(subs);
        setAccounts(accts);
        const paper = accts.find((a) => a.broker_id === "paper");
        if (paper) setBrokerAccountId(paper.id);
        else if (accts[0]) setBrokerAccountId(accts[0].id);
        const active = subs.find((s) => s.strategy_id === id && s.status === "active");
        if (active) {
          setExecutionMode(active.execution_mode ?? "paper");
          setSignalMode(active.signal_mode ?? "auto");
          if (active.broker_account_id) setBrokerAccountId(active.broker_account_id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load strategy");
    }
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  async function subscribe() {
    if (!token) {
      router.push(LOGIN_PATH);
      return;
    }
    setBusy("subscribe");
    setError(null);
    try {
      const pool = executionMode === "paper"
        ? accounts.filter((a) => a.broker_id === "paper")
        : accounts.filter((a) => a.broker_id !== "paper");
      const accountId = brokerAccountId || pool[0]?.id;
      await api.subscribeToStrategy(token, id, {
        broker_account_id: accountId,
        execution_mode: executionMode,
        signal_mode: signalMode,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscribe failed");
    } finally {
      setBusy(null);
    }
  }

  async function cancelSub() {
    if (!token || !mySub) return;
    setBusy("cancel");
    setError(null);
    try {
      await api.cancelSubscription(token, mySub.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setBusy(null);
    }
  }

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      router.push(LOGIN_PATH);
      return;
    }
    setBusy("review");
    setError(null);
    try {
      await api.createStrategyReview(token, id, { rating, comment });
      setComment("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed");
    } finally {
      setBusy(null);
    }
  }

  if (!strategy && !error) {
    return (
      <AppShell signedIn={Boolean(token)} showGuru={isGuru}>
        <LoadingScreen label="Loading strategy" />
      </AppShell>
    );
  }

  return (
    <AppShell signedIn={Boolean(token)} showGuru={isGuru}>
      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {strategy && (
        <>
          <PageHeader
            title={strategy.title}
            description={`${strategy.risk_level} risk · $${Number(strategy.monthly_price).toFixed(2)}/mo${strategy.avg_rating != null ? ` · ★ ${strategy.avg_rating} (${strategy.review_count})` : ""} · ${strategy.subscriber_count} subscribers`}
          />
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <GuruByline name={strategy.guru_name} size="md" />
            <div className="flex flex-wrap items-center gap-2">
              <ReturnBadge value={estimateReturn(strategy.performance)} />
              <TrustIndicators
                guruName={strategy.guru_name}
                trustScore={strategy.performance?.trust_score}
              />
            </div>
          </div>

          <Card className="mb-6 overflow-hidden">
            <CardHeader>
              <CardTitle>Equity curve</CardTitle>
              <CardDescription>
                Backtested performance trajectory — illustrative curve from disclosed strategy metrics.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EquityChart
                data={synthesizeEquityCurve(strategy.id, strategy.performance)}
                xKey="bar"
                yKey="equity"
                height={280}
                formatY={(v) => `$${v.toFixed(0)}`}
                emptyTitle="Performance curve pending"
                emptyDescription="Backtest metrics will populate this chart once available."
              />
              <div className="mt-4">
                <StrategyMetricsGrid performance={strategy.performance} />
              </div>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>How it works</CardTitle>
              <CardDescription>From discovery to profit in four steps.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfitStepper />
            </CardContent>
          </Card>

          <ProfitJourneyBanner variant="signals" className="mb-6" />

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Live market</CardTitle>
              <CardDescription>
                Real-time price for {strategySymbol} — the symbol this strategy monitors and trades.
                Updates every ~12 seconds.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LivePriceChart
                symbol={strategySymbol}
                token={token}
                barDays={120}
                height={360}
                strategyId={strategy.id}
                templateId={strategy.template_id}
                config={strategy.config}
                description={
                  strategy.template_id
                    ? `Template: ${strategy.template_id.replace(/_/g, " ")} — overlays match algo rules`
                    : undefined
                }
              />
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Backtested performance</CardTitle>
              <CardDescription>
                Platform-computed metrics from historical simulation of the disclosed rules.
                {strategy.template_id && ` Template: ${strategy.template_id.replace(/_/g, " ")}.`}
                {strategy.automation_enabled && !strategy.automation_paused && " Runs automatically for subscribers."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PerformanceMetrics performance={strategy.performance} />
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="leading-relaxed">{strategy.description}</p>

              <div>
                <h3 className="mb-2 text-sm font-semibold">Rules disclosure</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {strategy.rules_disclosure}
                </p>
              </div>

              {strategy.tags?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {strategy.tags.map((t) => (
                    <Badge key={t} variant="outline">
                      {t}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="border-t border-border pt-4">
                {mySub ? (
                  <div className="space-y-4">
                    <ExecutionExplainer
                      value={mySub.execution_mode ?? "paper"}
                      onChange={async (mode) => {
                        if (!token) return;
                        const pool = mode === "paper"
                          ? accounts.filter((a) => a.broker_id === "paper")
                          : accounts.filter((a) => a.broker_id !== "paper");
                        await api.updateSubscription(token, mySub.id, {
                          execution_mode: mode,
                          broker_account_id: pool[0]?.id ?? null,
                        });
                        await load();
                      }}
                    />
                    <span className="block text-sm text-muted-foreground capitalize">
                      Signal: {(mySub.signal_mode ?? "auto").replace(/_/g, " ")}
                    </span>
                    <Button variant="secondary" onClick={cancelSub} disabled={busy === "cancel"}>
                      {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <ExecutionExplainer
                      value={executionMode}
                      onChange={(mode) => {
                        setExecutionMode(mode);
                        const pool = mode === "paper"
                          ? accounts.filter((a) => a.broker_id === "paper")
                          : accounts.filter((a) => a.broker_id !== "paper");
                        if (pool[0]) setBrokerAccountId(pool[0].id);
                      }}
                    />
                    <Field label="Signal mode" className="min-w-[160px]">
                      <Select
                        value={signalMode}
                        onChange={(e) => setSignalMode(e.target.value as SignalMode)}
                      >
                        <option value="auto">Auto-execute</option>
                        <option value="approve">Approve each</option>
                        <option value="notify_only">Notify only</option>
                      </Select>
                    </Field>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                      {accounts.length > 0 && (
                        <Field label="Broker account" className="flex-1">
                          <Select
                            value={brokerAccountId}
                            onChange={(e) => setBrokerAccountId(e.target.value)}
                          >
                            {(executionMode === "paper"
                              ? accounts.filter((a) => a.broker_id === "paper")
                              : accounts.filter((a) => a.broker_id !== "paper")
                            ).map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.display_name || a.broker_id} ({a.external_account_id})
                              </option>
                            ))}
                          </Select>
                        </Field>
                      )}
                      <Button onClick={subscribe} disabled={busy === "subscribe"}>
                        {busy === "subscribe" ? "Subscribing…" : "Subscribe"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reviews</CardTitle>
              <CardDescription>
                {reviews.length === 0
                  ? "No reviews yet."
                  : `${reviews.length} review${reviews.length === 1 ? "" : "s"}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {mySub && (
                <form className="mb-6 max-w-md space-y-4 border-b border-border pb-6" onSubmit={submitReview}>
                  <Field label="Rating">
                    <Select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Comment">
                    <Input
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share your experience"
                      required
                      minLength={3}
                    />
                  </Field>
                  <Button type="submit" disabled={busy === "review"}>
                    {busy === "review" ? "Posting…" : "Post review"}
                  </Button>
                </form>
              )}

              {reviews.length === 0 ? (
                <EmptyState title="No reviews yet" />
              ) : (
                <ul className="space-y-3">
                  {reviews.map((r) => (
                    <li key={r.id} className="rounded-lg border border-border p-4 text-sm">
                      <span className="font-medium">★ {r.rating}</span>
                      <span className="text-muted-foreground"> — {r.comment}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </AppShell>
  );
}
