"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type BrokerAccount,
  type Review,
  type Strategy,
  type Subscription,
  type User,
} from "@/lib/api";

export default function StrategyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [brokerAccountId, setBrokerAccountId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const token = typeof window !== "undefined" ? localStorage.getItem("hft_token") : null;
  const isGuru = user?.roles.some((r) => r === "GURU" || r === "ADMIN") ?? false;

  const mySub = subscriptions.find(
    (s) => s.strategy_id === id && s.status === "active"
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, revs] = await Promise.all([
        api.getMarketplaceStrategy(id),
        api.listStrategyReviews(id),
      ]);
      setStrategy(s);
      setReviews(revs);

      const authToken = localStorage.getItem("hft_token");
      if (authToken) {
        const me = await api.me(authToken);
        setUser(me);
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
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function subscribe() {
    if (!token) {
      router.push("/");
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
      router.push("/");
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
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} signedIn={Boolean(token)} />

      {error && <p className="error">{error}</p>}

      {strategy && (
        <>
          <section className="hero">
            <h1>{strategy.title}</h1>
            <p>
              {strategy.risk_level} risk · ${Number(strategy.monthly_price).toFixed(2)}/mo
              {strategy.avg_rating != null && ` · ★ ${strategy.avg_rating} (${strategy.review_count})`}
              {` · ${strategy.subscriber_count} subscribers`}
            </p>
          </section>

          <section className="panel">
            <h2>Overview</h2>
            <p style={{ marginTop: 0, lineHeight: 1.55 }}>{strategy.description}</p>
            <h2>Rules disclosure</h2>
            <p className="muted" style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
              {strategy.rules_disclosure}
            </p>
            {strategy.tags?.length > 0 && (
              <div className="row">
                {strategy.tags.map((t) => (
                  <span key={t} className="chip">
                    {t}
                  </span>
                ))}
              </div>
            )}

            <div style={{ marginTop: "1.25rem" }}>
              {mySub ? (
                <button className="btn secondary" onClick={cancelSub} disabled={busy === "cancel"}>
                  {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
                </button>
              ) : (
                <div className="row" style={{ alignItems: "end" }}>
                  {accounts.length > 0 && (
                    <label>
                      Broker account
                      <select
                        value={brokerAccountId}
                        onChange={(e) => setBrokerAccountId(e.target.value)}
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.display_name || a.broker_id} ({a.external_account_id})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button className="btn" onClick={subscribe} disabled={busy === "subscribe"}>
                    {busy === "subscribe" ? "Subscribing…" : "Subscribe"}
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="panel" style={{ marginTop: "1.25rem" }}>
            <h2>Reviews</h2>
            {mySub && (
              <form className="form" onSubmit={submitReview} style={{ marginBottom: "1.25rem" }}>
                <label>
                  Rating
                  <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Comment
                  <input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your experience"
                    required
                    minLength={3}
                  />
                </label>
                <button className="btn" type="submit" disabled={busy === "review"}>
                  {busy === "review" ? "Posting…" : "Post review"}
                </button>
              </form>
            )}

            {reviews.length === 0 ? (
              <p className="muted">No reviews yet.</p>
            ) : (
              <ul className="position-list">
                {reviews.map((r) => (
                  <li key={r.id}>
                    <strong>★ {r.rating}</strong> — {r.comment}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
