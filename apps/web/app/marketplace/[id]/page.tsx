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
        if (accts[0]) setBrokerAccountId(accts[0].id);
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
      await api.subscribeToStrategy(token, id, brokerAccountId || undefined);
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
          <GuruByline name={strategy.guru_name} size="md" className="mb-6" />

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
                  <Button variant="secondary" onClick={cancelSub} disabled={busy === "cancel"}>
                    {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
                  </Button>
                ) : (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                    {accounts.length > 0 && (
                      <Field label="Broker account" className="flex-1">
                        <Select
                          value={brokerAccountId}
                          onChange={(e) => setBrokerAccountId(e.target.value)}
                        >
                          {accounts.map((a) => (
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
