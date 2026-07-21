"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type HoldingOut,
  type PerformanceResponse,
  type PortfolioOverview,
  type User,
} from "@/lib/api";

function EquityCurve({ points }: { points: { as_of: string; equity: number }[] }) {
  const path = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map((p) => p.equity);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const w = 640;
    const h = 160;
    const pad = 8;
    const coords = points.map((p, i) => {
      const x = pad + (i / Math.max(points.length - 1, 1)) * (w - pad * 2);
      const y = h - pad - ((p.equity - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { d: `M ${coords.join(" L ")}`, w, h, min, max };
  }, [points]);

  if (!path) {
    return <p className="muted">No performance points yet — sync to start the curve.</p>;
  }

  return (
    <div>
      <svg viewBox={`0 0 ${path.w} ${path.h}`} width="100%" height="160" role="img" aria-label="Equity curve">
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          points={path.d.replace(/^M /, "").replace(/ L /g, " ")}
        />
      </svg>
      <div className="row muted" style={{ justifyContent: "space-between", fontSize: "0.85rem" }}>
        <span>Min {path.min.toFixed(2)}</span>
        <span>Max {path.max.toFixed(2)}</span>
      </div>
    </div>
  );
}

export default function PortfolioPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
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
    const authToken = localStorage.getItem("hft_token");
    if (!authToken) {
      router.replace("/");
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
        router.replace("/");
      });
  }, [router, refresh]);

  async function syncNow() {
    const authToken = localStorage.getItem("hft_token");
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
    const authToken = localStorage.getItem("hft_token");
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

  if (!user) {
    return (
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  const isGuru = user.roles.some((r) => r === "GURU" || r === "ADMIN");

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} />

      <section className="hero">
        <h1>Portfolio</h1>
        <p>Aggregated balances and holdings across linked broker accounts.</p>
      </section>

      {error && <p className="error">{error}</p>}

      <div className="row" style={{ marginBottom: "1rem", gap: "0.75rem" }}>
        <button className="btn" onClick={syncNow} disabled={busy}>
          {busy ? "Working…" : "Sync"}
        </button>
        <button className="btn secondary" onClick={exportCsv} disabled={busy}>
          Export CSV
        </button>
      </div>

      <div className="card-grid">
        <div className="stat">
          <div className="label">Total equity</div>
          <div className="value">{(overview?.total_equity ?? 0).toFixed(2)}</div>
        </div>
        <div className="stat">
          <div className="label">Cash</div>
          <div className="value">{(overview?.total_cash ?? 0).toFixed(2)}</div>
        </div>
        <div className="stat">
          <div className="label">Unrealized P&amp;L</div>
          <div className="value">{(overview?.total_unrealized_pnl ?? 0).toFixed(2)}</div>
        </div>
        <div className="stat">
          <div className="label">Positions</div>
          <div className="value">{overview?.position_count ?? 0}</div>
        </div>
      </div>

      <section className="panel" style={{ marginTop: "1.75rem" }}>
        <h2>Holdings</h2>
        {holdings.length === 0 ? (
          <p className="muted">No holdings yet. Sync after a fill to populate.</p>
        ) : (
          <div className="account-list">
            {holdings.map((h) => (
              <div key={h.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong>
                      {h.symbol} · {h.side.toUpperCase()} {h.quantity}
                    </strong>
                    <div className="muted">
                      avg {h.average_entry.toFixed(2)} · mv {h.market_value.toFixed(2)} · pnl{" "}
                      {h.unrealized_pnl.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.75rem" }}>
        <h2>Performance</h2>
        {performance?.summary && performance.summary.point_count > 0 && (
          <p className="muted" style={{ marginBottom: "1rem" }}>
            Drawdown {performance.summary.drawdown.toFixed(2)} · Total P&amp;L{" "}
            {performance.summary.pnl_total.toFixed(2)} · Points {performance.summary.point_count}
          </p>
        )}
        <EquityCurve points={performance?.points ?? []} />
      </section>
    </main>
  );
}
