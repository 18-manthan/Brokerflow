"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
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
  type User,
} from "@/lib/api";

export default function AiPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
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

  const isGuru = Boolean(
    user && (user.roles.includes("GURU") || user.roles.includes("ADMIN"))
  );

  const refresh = useCallback(async (token: string, guru: boolean) => {
    const [listed, jobList, flagList, provList] = await Promise.all([
      api.listMarketplaceStrategies({ sort: "newest" }),
      api.listAiJobs(token),
      api.listAnomalyFlags(token),
      api.listMarketDataProviders(token),
    ]);
    setStrategies(listed);
    setJobs(jobList);
    setFlags(flagList);
    setProviders(provList);
    let mine: Strategy[] = [];
    if (guru) {
      mine = await api.listMyStrategies(token);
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
    const token = localStorage.getItem("hft_token");
    if (!token) {
      router.replace("/");
      return;
    }
    api
      .me(token)
      .then(async (me) => {
        setUser(me);
        const guru = me.roles.includes("GURU") || me.roles.includes("ADMIN");
        await refresh(token, guru);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load");
        localStorage.removeItem("hft_token");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function runScore() {
    const token = localStorage.getItem("hft_token");
    if (!token || !scoreStrategyId) return;
    setBusy("score");
    setError(null);
    try {
      const result = await api.scoreStrategy(token, {
        strategy_id: scoreStrategyId,
        symbol: scoreSymbol,
        days,
        provider: provider || undefined,
        push_to_marketplace: true,
      });
      setScoreResult(result);
      await refresh(token, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Score failed");
    } finally {
      setBusy(null);
    }
  }

  async function runBacktest() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("backtest");
    setError(null);
    try {
      const result = await api.runBacktest(token, {
        strategy_id: scoreStrategyId || undefined,
        symbol,
        days,
        provider: provider || undefined,
      });
      setBacktest(result);
      await refresh(token, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backtest failed");
    } finally {
      setBusy(null);
    }
  }

  async function fetchQuote() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("quote");
    setError(null);
    try {
      const q = await api.getMarketQuote(token, symbol, provider || undefined);
      setQuote(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quote failed");
    } finally {
      setBusy(null);
    }
  }

  async function runRecommend() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("recommend");
    setError(null);
    try {
      const result = await api.recommendStrategies(token, {
        risk_tolerance: riskTolerance,
        limit: 5,
      });
      setRecs(result);
      await refresh(token, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recommend failed");
    } finally {
      setBusy(null);
    }
  }

  async function runAnomaly() {
    const token = localStorage.getItem("hft_token");
    if (!token || !user) return;
    setBusy("anomaly");
    setError(null);
    try {
      const result = await api.checkAnomalies(token, {
        user_id: user.id,
        recent_order_notional: [1200, 1500, 1800, 22000],
        order_count_1h: 22,
        failed_risk_checks_1h: 6,
      });
      setAnomaly(result);
      await refresh(token, isGuru);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anomaly check failed");
    } finally {
      setBusy(null);
    }
  }

  if (!user) {
    return (
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  const scoreOptions =
    myStrategies.length > 0 ? myStrategies : strategies.slice(0, 20);

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} />

      <section className="hero">
        <h1>AI / Analytics</h1>
        <p className="muted">
          Score strategies into marketplace trust scores, run simple backtests, get
          recommendations, and flag anomalous trading patterns.
        </p>
      </section>

      {error && (
        <p className="error" style={{ marginTop: "1rem" }}>
          {error}
        </p>
      )}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Market data</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Add API keys to <code>.env</code> (see README). Providers auto-failover if one is down.
        </p>
        <ul style={{ fontSize: "0.85rem", marginTop: "0.5rem" }}>
          {providers.map((p) => (
            <li key={p.id}>
              {p.name} — {p.configured ? "configured" : "not configured"}
              {p.docs_url ? (
                <>
                  {" "}
                  ·{" "}
                  <a href={p.docs_url} target="_blank" rel="noreferrer">
                    get key
                  </a>
                </>
              ) : null}
            </li>
          ))}
        </ul>
        <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
          <label>
            Symbol{" "}
            <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} style={{ width: "5rem" }} />
          </label>
          <select value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="">Auto (failover)</option>
            <option value="finnhub">Finnhub</option>
            <option value="alpha_vantage">Alpha Vantage</option>
            <option value="twelve_data">Twelve Data</option>
          </select>
          <button type="button" className="btn secondary" onClick={fetchQuote} disabled={busy === "quote"}>
            {busy === "quote" ? "Fetching…" : "Get quote"}
          </button>
        </div>
        {quote && (
          <p style={{ marginTop: "0.75rem" }}>
            {quote.symbol} ${quote.price.toFixed(2)} via <strong>{quote.provider}</strong>
            {quote.change_pct != null ? ` (${quote.change_pct.toFixed(2)}%)` : ""}
          </p>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Strategy scoring</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Computes Sharpe, max drawdown, win rate, and trust score from live market returns for the symbol below.
        </p>
        <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
          <select
            value={scoreStrategyId}
            onChange={(e) => setScoreStrategyId(e.target.value)}
            style={{ minWidth: "16rem" }}
          >
            <option value="">Select strategy…</option>
            {scoreOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <label>
            Score symbol{" "}
            <input
              value={scoreSymbol}
              onChange={(e) => setScoreSymbol(e.target.value.toUpperCase())}
              style={{ width: "5rem" }}
            />
          </label>
          <button type="button" className="btn" onClick={runScore} disabled={!scoreStrategyId || busy === "score"}>
            {busy === "score" ? "Scoring…" : "Score & push"}
          </button>
        </div>
        {scoreResult && (
          <div className="stats" style={{ marginTop: "1rem" }}>
            <div>
              <div className="label">Trust</div>
              <div className="value">{scoreResult.trust_score}</div>
            </div>
            <div>
              <div className="label">Sharpe</div>
              <div className="value">{scoreResult.sharpe}</div>
            </div>
            <div>
              <div className="label">Max DD</div>
              <div className="value">{(scoreResult.max_drawdown * 100).toFixed(1)}%</div>
            </div>
            <div>
              <div className="label">Win rate</div>
              <div className="value">{(scoreResult.win_rate * 100).toFixed(0)}%</div>
            </div>
            <div>
              <div className="label">Pushed</div>
              <div className="value">{scoreResult.pushed_to_marketplace ? "Yes" : "No"}</div>
            </div>
            {scoreResult.data_provider && (
              <div>
                <div className="label">Data</div>
                <div className="value">{scoreResult.data_provider}</div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Backtest</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Runs on live daily bars from Finnhub / Alpha Vantage / Twelve Data only.
        </p>
        <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
          <label>
            Symbol{" "}
            <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} style={{ width: "5rem" }} />
          </label>
          <label>
            Days{" "}
            <input
              type="number"
              min={10}
              max={500}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              style={{ width: "5rem" }}
            />
          </label>
          <button type="button" className="btn" onClick={runBacktest} disabled={busy === "backtest"}>
            {busy === "backtest" ? "Running…" : "Run backtest"}
          </button>
        </div>
        {backtest && (
          <>
            <div className="stats" style={{ marginTop: "1rem" }}>
              <div>
                <div className="label">Return</div>
                <div className="value">{backtest.total_return_pct}%</div>
              </div>
              <div>
                <div className="label">Ending equity</div>
                <div className="value">${backtest.ending_equity.toLocaleString()}</div>
              </div>
              <div>
                <div className="label">Trades</div>
                <div className="value">{backtest.trades}</div>
              </div>
              <div>
                <div className="label">Max DD</div>
                <div className="value">{(backtest.max_drawdown * 100).toFixed(1)}%</div>
              </div>
            </div>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              Data: {backtest.data_provider} · {backtest.bars_used} bars
              {backtest.provider_errors?.length ? ` · fallback: ${backtest.provider_errors.join("; ")}` : ""}
            </p>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              Equity curve points:{" "}
              {backtest.equity_curve.map((p) => `d${p.day}=$${p.equity}`).join(" · ")}
            </p>
          </>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Recommendations</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Match published marketplace strategies to your risk tolerance and trust scores.
        </p>
        <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
          <select value={riskTolerance} onChange={(e) => setRiskTolerance(e.target.value)}>
            <option value="low">Low risk</option>
            <option value="medium">Medium risk</option>
            <option value="high">High risk</option>
          </select>
          <button type="button" className="btn" onClick={runRecommend} disabled={busy === "recommend"}>
            {busy === "recommend" ? "Matching…" : "Get recommendations"}
          </button>
        </div>
        {recs && recs.recommendations.length === 0 && (
          <p className="muted">No published strategies yet — publish one from the Guru console.</p>
        )}
        {recs && recs.recommendations.length > 0 && (
          <ul style={{ marginTop: "1rem", paddingLeft: "1.25rem" }}>
            {recs.recommendations.map((r) => (
              <li key={r.strategy_id} style={{ marginBottom: "0.75rem" }}>
                <Link href={`/marketplace/${r.strategy_id}`}>{r.title}</Link>
                {" · "}
                match {r.match_score}
                {r.trust_score != null ? ` · trust ${r.trust_score}` : ""}
                <div className="muted" style={{ fontSize: "0.85rem" }}>
                  {r.reason}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Anomaly check</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Demo check with elevated order velocity and a notional spike — flags are stored for review.
        </p>
        <button type="button" className="btn" onClick={runAnomaly} disabled={busy === "anomaly"}>
          {busy === "anomaly" ? "Checking…" : "Run demo anomaly scan"}
        </button>
        {anomaly && (
          <p style={{ marginTop: "0.75rem" }}>
            {anomaly.flagged
              ? `${anomaly.flags.length} flag(s) raised`
              : "No anomalies detected"}
          </p>
        )}
        {flags.length > 0 && (
          <ul style={{ marginTop: "0.75rem", paddingLeft: "1.25rem" }}>
            {flags.slice(0, 10).map((f) => (
              <li key={f.id}>
                <strong>{f.severity}</strong> · {f.code}: {f.message}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Recent jobs</h2>
        {jobs.length === 0 ? (
          <p className="muted">No analytics jobs yet.</p>
        ) : (
          <ul style={{ paddingLeft: "1.25rem" }}>
            {jobs.slice(0, 12).map((j) => (
              <li key={j.id}>
                {j.job_type} · {j.status} · {new Date(j.created_at).toLocaleString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
