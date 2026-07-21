"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { api, type RiskLevel, type Strategy, type User } from "@/lib/api";

export default function MarketplacePage() {
  const [user, setUser] = useState<User | null>(null);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [q, setQ] = useState("");
  const [risk, setRisk] = useState<"" | RiskLevel>("");
  const [sort, setSort] = useState<"newest" | "rating" | "price">("newest");
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const token = typeof window !== "undefined" ? localStorage.getItem("hft_token") : null;
  const isGuru = user?.roles.some((r) => r === "GURU" || r === "ADMIN") ?? false;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listMarketplaceStrategies({
        q: q || undefined,
        risk_level: risk || undefined,
        sort,
        tag: tag || undefined,
      });
      setStrategies(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load strategies");
    } finally {
      setLoading(false);
    }
  }, [q, risk, sort, tag]);

  useEffect(() => {
    const authToken = localStorage.getItem("hft_token");
    if (authToken) {
      api.me(authToken).then(setUser).catch(() => setUser(null));
    }
    load();
  }, [load]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    load();
  }

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} signedIn={Boolean(token)} />

      <section className="hero">
        <h1>Strategy Marketplace</h1>
        <p>Browse published Trade Guru strategies. Filter by risk, tag, or search.</p>
      </section>

      <form className="panel form marketplace-filters" onSubmit={onSearch}>
        <label>
          Search
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Momentum, mean reversion…" />
        </label>
        <div className="row" style={{ alignItems: "end" }}>
          <label style={{ flex: 1 }}>
            Risk
            <select value={risk} onChange={(e) => setRisk(e.target.value as "" | RiskLevel)}>
              <option value="">Any</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label style={{ flex: 1 }}>
            Sort
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "newest" | "rating" | "price")}
            >
              <option value="newest">Newest</option>
              <option value="rating">Rating</option>
              <option value="price">Price</option>
            </select>
          </label>
          <label style={{ flex: 1 }}>
            Tag
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="equities" />
          </label>
          <button className="btn" type="submit">
            Apply
          </button>
        </div>
      </form>

      {error && <p className="error">{error}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : strategies.length === 0 ? (
        <p className="muted">No published strategies yet.</p>
      ) : (
        <div className="account-list" style={{ marginTop: "1.5rem" }}>
          {strategies.map((s) => (
            <Link key={s.id} href={`/marketplace/${s.id}`} className="account-card strategy-card">
              <div className="account-head">
                <div>
                  <strong>{s.title}</strong>
                  <div className="muted">
                    {s.risk_level} · ${Number(s.monthly_price).toFixed(2)}/mo
                    {s.avg_rating != null && ` · ★ ${s.avg_rating}`} · {s.subscriber_count}{" "}
                    subscribers
                  </div>
                </div>
                <span className="chip">{s.status}</span>
              </div>
              <p className="muted" style={{ margin: "0.75rem 0 0" }}>
                {s.description.slice(0, 160)}
                {s.description.length > 160 ? "…" : ""}
              </p>
              {s.tags?.length > 0 && (
                <div className="row" style={{ marginTop: "0.75rem" }}>
                  {s.tags.map((t) => (
                    <span key={t} className="chip">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
