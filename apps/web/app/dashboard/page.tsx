"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type BrokerAccount,
  type BrokerInfo,
  type Position,
  type User,
} from "@/lib/api";

function DashboardContent() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [brokers, setBrokers] = useState<BrokerInfo[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [positionsByAccount, setPositionsByAccount] = useState<Record<string, Position[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeSubs, setActiveSubs] = useState(0);

  const token = typeof window !== "undefined" ? localStorage.getItem("hft_token") : null;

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
    const authToken = localStorage.getItem("hft_token");
    if (!authToken) {
      router.replace("/");
      return;
    }
    api
      .me(authToken)
      .then(async (me) => {
        setUser(me);
        await refreshBrokerData(authToken);
        try {
          const subs = await api.listMySubscriptions(authToken);
          setActiveSubs(subs.filter((s) => s.status === "active").length);
        } catch {
          setActiveSubs(0);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load profile");
        localStorage.removeItem("hft_token");
      });
  }, [router, refreshBrokerData]);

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

  if (!user) {
    return (
      <main className="shell">
        {error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}
      </main>
    );
  }

  const openPositions = Object.values(positionsByAccount).reduce((n, list) => n + list.length, 0);
  const paperReady = brokers.some((b) => b.broker_id === "paper" && b.oauth_ready);
  const isGuru = user.roles.some((r) => r === "GURU" || r === "ADMIN");

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} showAdmin={Boolean(user?.roles.includes("ADMIN"))} />

      <section className="hero">
        <h1>Welcome, {user.full_name}</h1>
        <p className="muted">
          {user.email} · {user.roles.join(", ")}
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      <div className="card-grid">
        <div className="stat">
          <div className="label">Connected brokers</div>
          <div className="value">{accounts.length}</div>
        </div>
        <div className="stat">
          <div className="label">Active strategies</div>
          <div className="value">{activeSubs}</div>
        </div>
        <div className="stat">
          <div className="label">Open positions</div>
          <div className="value">{openPositions}</div>
        </div>
      </div>

      <section className="panel" style={{ marginTop: "1.75rem" }} id="platform-status">
        <h2>Platform status</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Modules 1–10 are live — what&apos;s working on this platform right now.
        </p>

        <div className="module-status-list">
          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 1 · Identity</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Signed in as {user.full_name} ({user.email}) · {user.roles.join(", ")}
              </p>
            </div>
            <span className="module-status-cta muted">Done</span>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 2 · Brokers</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                {accounts.length === 0
                  ? "No linked accounts yet — link paper trading to continue."
                  : `${accounts.length} linked account${accounts.length === 1 ? "" : "s"} · sync & positions ready.`}
              </p>
            </div>
            <span className="module-status-cta">
              {accounts.length === 0 ? (
                <button type="button" onClick={linkPaper} disabled={!paperReady || busy === "link"}>
                  {busy === "link" ? "Starting…" : "Link paper"}
                </button>
              ) : (
                <a href="#broker-accounts">Manage accounts</a>
              )}
            </span>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 3 · Marketplace</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Browse & subscribe to guru strategies
                {activeSubs > 0
                  ? ` · ${activeSubs} active subscription${activeSubs === 1 ? "" : "s"}`
                  : " · no active subscriptions yet"}
                .
              </p>
            </div>
            <Link className="module-status-cta" href="/marketplace">
              Open marketplace
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 4 · Orders</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Execution / OMS — view orders from strategy signals on your broker.
              </p>
            </div>
            <Link className="module-status-cta" href="/orders">
              View orders
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 5 · Portfolio</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Aggregated balances, holdings, equity curve, and CSV report.
              </p>
            </div>
            <Link className="module-status-cta" href="/portfolio">
              Open portfolio
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 6 · Risk</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Pre-trade limits, compliance ledger, breach alerts — gates execution orders.
              </p>
            </div>
            <Link className="module-status-cta" href="/risk">
              Risk settings
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 7 · Notifications</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                In-app inbox, channel preferences, trade/risk alerts via console email/SMS/push.
              </p>
            </div>
            <Link className="module-status-cta" href="/notifications">
              Open alerts
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 8 · Billing</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Subscription invoices, 20% platform commission, guru payouts (console payments).
              </p>
            </div>
            <Link className="module-status-cta" href="/billing">
              Open billing
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 9 · AI / Analytics</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Strategy scoring &amp; trust scores, backtests, recommendations, anomaly flags.
              </p>
            </div>
            <Link className="module-status-cta" href="/ai">
              Open AI lab
            </Link>
          </div>

          <div className="module-status-row">
            <div>
              <div className="module-status-head">
                <strong>Module 10 · Admin</strong>
                <span className="badge-working">Working</span>
              </div>
              <p className="muted">
                Health dashboard, strategy moderation, dispute tickets, user suspend/verify.
              </p>
            </div>
            <Link className="module-status-cta" href="/admin">
              Open admin
            </Link>
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1.75rem" }} id="broker-accounts">
        <h2>Broker accounts</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Link a brokerage via OAuth. Paper trading is available now; live brokers come next.
        </p>

        <div className="row" style={{ marginBottom: "1rem" }}>
          <button className="btn" onClick={linkPaper} disabled={!paperReady || busy === "link"}>
            {busy === "link" ? "Starting…" : "Link Paper Trading"}
          </button>
        </div>

        {accounts.length === 0 ? (
          <p className="muted">No linked accounts yet.</p>
        ) : (
          <div className="account-list">
            {accounts.map((acct) => (
              <div key={acct.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong>{acct.display_name || acct.broker_id}</strong>
                    <div className="muted">
                      {acct.broker_id} · {acct.external_account_id} · {acct.status}
                    </div>
                  </div>
                  <div className="row">
                    <button
                      className="btn secondary"
                      onClick={() => syncAccount(acct.id)}
                      disabled={busy === `sync-${acct.id}`}
                    >
                      {busy === `sync-${acct.id}` ? "Syncing…" : "Sync"}
                    </button>
                    <button
                      className="btn secondary"
                      onClick={() => unlinkAccount(acct.id)}
                      disabled={busy === `unlink-${acct.id}`}
                    >
                      Unlink
                    </button>
                  </div>
                </div>

                {acct.balance && (
                  <div className="card-grid" style={{ marginTop: "0.85rem" }}>
                    <div className="stat">
                      <div className="label">Cash</div>
                      <div className="value">
                        {acct.balance.currency} {acct.balance.cash.toLocaleString()}
                      </div>
                    </div>
                    <div className="stat">
                      <div className="label">Buying power</div>
                      <div className="value">
                        {acct.balance.buying_power.toLocaleString()}
                      </div>
                    </div>
                    <div className="stat">
                      <div className="label">Equity</div>
                      <div className="value">{acct.balance.equity.toLocaleString()}</div>
                    </div>
                  </div>
                )}

                <div style={{ marginTop: "0.85rem" }}>
                  <div className="muted" style={{ marginBottom: "0.35rem" }}>
                    Positions
                  </div>
                  {(positionsByAccount[acct.id] ?? []).length === 0 ? (
                    <p className="muted" style={{ margin: 0 }}>
                      No open positions.
                    </p>
                  ) : (
                    <ul className="position-list">
                      {(positionsByAccount[acct.id] ?? []).map((p) => (
                        <li key={`${acct.id}-${p.symbol}`}>
                          <strong>{p.symbol}</strong> · {p.side} {p.quantity} @{" "}
                          {p.average_entry_price} · MV {p.market_value.toLocaleString()}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: "1.25rem" }}>
          <div className="muted" style={{ marginBottom: "0.5rem" }}>
            Coming soon
          </div>
          <div className="row">
            {brokers
              .filter((b) => !b.oauth_ready)
              .map((b) => (
                <span key={b.broker_id} className="chip">
                  {b.display_name}
                </span>
              ))}
          </div>
        </div>
      </section>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <p className="muted">Loading…</p>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
