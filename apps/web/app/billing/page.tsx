"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type BillingInvoice,
  type BillingPayout,
  type FinancialReport,
  type GuruEarnings,
  type User,
} from "@/lib/api";

export default function BillingPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [guruInvoices, setGuruInvoices] = useState<BillingInvoice[]>([]);
  const [earnings, setEarnings] = useState<GuruEarnings | null>(null);
  const [payouts, setPayouts] = useState<BillingPayout[]>([]);
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isGuru = Boolean(
    user && (user.roles.includes("GURU") || user.roles.includes("ADMIN"))
  );

  const refresh = useCallback(
    async (token: string, guru: boolean) => {
      const myInvoices = await api.listBillingInvoices(token);
      setInvoices(myInvoices);
      const rep = await api.getBillingReport(token);
      setReport(rep);
      if (guru) {
        const [gi, earn, po] = await Promise.all([
          api.listGuruInvoices(token),
          api.getGuruEarnings(token),
          api.listGuruPayouts(token),
        ]);
        setGuruInvoices(gi);
        setEarnings(earn);
        setPayouts(po);
      }
    },
    []
  );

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
  }, [router, refresh]);

  async function requestPayout() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await api.requestGuruPayout(token);
      await refresh(token, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payout failed");
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} />

      <section className="hero">
        <h1>Billing</h1>
        <p className="muted">
          Subscription invoices, platform commission (20%), and guru payouts. Payments use a
          console mock provider locally — swap for Stripe later.
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      {report && (
        <div className="card-grid">
          <div className="stat">
            <div className="label">Paid invoices</div>
            <div className="value">{report.invoices_paid}</div>
          </div>
          <div className="stat">
            <div className="label">Gross revenue</div>
            <div className="value">
              {report.currency} {Number(report.gross_revenue).toLocaleString()}
            </div>
          </div>
          <div className="stat">
            <div className="label">Platform fees</div>
            <div className="value">{Number(report.platform_fees).toLocaleString()}</div>
          </div>
        </div>
      )}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>My invoices</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Charges created when you subscribe to a paid strategy.
        </p>
        {invoices.length === 0 ? (
          <p className="muted">No invoices yet.</p>
        ) : (
          <div className="account-list">
            {invoices.map((inv) => (
              <div key={inv.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong>{inv.strategy_title}</strong>
                    <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                      {inv.currency} {Number(inv.amount_total).toFixed(2)} · {inv.status}
                      {inv.provider_payment_id ? ` · ${inv.provider_payment_id}` : ""}
                    </p>
                    <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                      {new Date(inv.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span className="chip">{inv.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {isGuru && (
        <>
          <section className="panel" style={{ marginTop: "1.25rem" }}>
            <div className="account-head">
              <div>
                <h2 style={{ margin: 0 }}>Guru earnings</h2>
                {earnings && (
                  <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                    Available {earnings.currency} {Number(earnings.available_balance).toFixed(2)} ·
                    Lifetime {Number(earnings.lifetime_earned).toFixed(2)} ·{" "}
                    {earnings.unpaid_earnings} unpaid line(s)
                  </p>
                )}
              </div>
              <button
                className="btn"
                type="button"
                disabled={busy || !earnings || Number(earnings.available_balance) <= 0}
                onClick={requestPayout}
              >
                {busy ? "Paying out…" : "Request payout"}
              </button>
            </div>

            {guruInvoices.length > 0 && (
              <div className="account-list" style={{ marginTop: "1rem" }}>
                {guruInvoices.slice(0, 10).map((inv) => (
                  <div key={inv.id} className="account-card">
                    <strong>{inv.strategy_title}</strong>
                    <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                      Your share {inv.currency} {Number(inv.guru_share).toFixed(2)} (fee{" "}
                      {Number(inv.platform_fee).toFixed(2)})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel" style={{ marginTop: "1.25rem" }}>
            <h2>Payout history</h2>
            {payouts.length === 0 ? (
              <p className="muted">No payouts yet.</p>
            ) : (
              <ul className="position-list">
                {payouts.map((p) => (
                  <li key={p.id}>
                    <strong>{p.status}</strong> · {p.currency} {Number(p.amount).toFixed(2)} ·{" "}
                    {new Date(p.created_at).toLocaleString()}
                    {p.provider_ref ? ` · ${p.provider_ref}` : ""}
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
