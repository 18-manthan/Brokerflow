"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type RiskLevel,
  type SignalSide,
  type Strategy,
  type TradeSignal,
  type User,
} from "@/lib/api";

const emptyForm = {
  title: "",
  description: "",
  rules_disclosure: "",
  risk_level: "medium" as RiskLevel,
  tags: "",
  monthly_price: "0",
};

const emptySignal = {
  strategy_id: "",
  symbol: "AAPL",
  side: "buy" as SignalSide,
  quantity: "1",
};

export default function GuruStrategiesPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [signalForm, setSignalForm] = useState(emptySignal);
  const [lastSignal, setLastSignal] = useState<TradeSignal | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const token = typeof window !== "undefined" ? localStorage.getItem("hft_token") : null;

  const refresh = useCallback(async (authToken: string) => {
    const list = await api.listMyStrategies(authToken);
    setStrategies(list);
    setSignalForm((prev) => {
      if (prev.strategy_id) return prev;
      const published = list.find((s) => s.status === "published");
      return published ? { ...prev, strategy_id: published.id } : prev;
    });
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
        if (!me.roles.some((r) => r === "GURU" || r === "ADMIN")) {
          setError("Guru role required");
          return;
        }
        setUser(me);
        await refresh(authToken);
      })
      .catch(() => {
        localStorage.removeItem("hft_token");
        router.replace("/");
      });
  }, [router, refresh]);

  function startEdit(s: Strategy) {
    setEditingId(s.id);
    setForm({
      title: s.title,
      description: s.description,
      rules_disclosure: s.rules_disclosure,
      risk_level: s.risk_level,
      tags: (s.tags || []).join(", "),
      monthly_price: String(s.monthly_price),
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy("save");
    setError(null);
    const body = {
      title: form.title,
      description: form.description,
      rules_disclosure: form.rules_disclosure,
      risk_level: form.risk_level,
      tags: form.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      monthly_price: Number(form.monthly_price) || 0,
    };
    try {
      if (editingId) {
        await api.updateStrategy(token, editingId, body);
      } else {
        await api.createStrategy(token, body);
      }
      resetForm();
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  async function publish(id: string) {
    if (!token) return;
    setBusy(`publish-${id}`);
    setError(null);
    try {
      await api.publishStrategy(token, id);
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setBusy(null);
    }
  }

  async function onEmitSignal(e: FormEvent) {
    e.preventDefault();
    if (!token || !signalForm.strategy_id) return;
    setBusy("signal");
    setError(null);
    try {
      const result = await api.emitSignal(token, {
        strategy_id: signalForm.strategy_id,
        symbol: signalForm.symbol.trim().toUpperCase(),
        side: signalForm.side,
        quantity: Number(signalForm.quantity),
        order_type: "market",
        client_signal_id: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      setLastSignal(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signal failed");
    } finally {
      setBusy(null);
    }
  }

  if (!user && !error) {
    return (
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  const published = strategies.filter((s) => s.status === "published");

  return (
    <main className="shell">
      <AppNav showGuru />

      <section className="hero">
        <h1>Publishing console</h1>
        <p>Create, edit, publish strategies, and emit trade signals.</p>
      </section>

      {error && <p className="error">{error}</p>}

      {user && (
        <>
          <section className="panel">
            <h2>{editingId ? "Edit strategy" : "New strategy"}</h2>
            <form className="form" onSubmit={onSubmit}>
              <label>
                Title
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  minLength={3}
                />
              </label>
              <label>
                Description
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  required
                  minLength={10}
                />
              </label>
              <label>
                Rules disclosure
                <input
                  value={form.rules_disclosure}
                  onChange={(e) => setForm({ ...form, rules_disclosure: e.target.value })}
                  required
                  minLength={10}
                />
              </label>
              <div className="row">
                <label style={{ flex: 1 }}>
                  Risk
                  <select
                    value={form.risk_level}
                    onChange={(e) =>
                      setForm({ ...form, risk_level: e.target.value as RiskLevel })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
                <label style={{ flex: 1 }}>
                  Monthly price
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.monthly_price}
                    onChange={(e) => setForm({ ...form, monthly_price: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Tags (comma-separated)
                <input
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="equities, momentum"
                />
              </label>
              <div className="row">
                <button className="btn" type="submit" disabled={busy === "save"}>
                  {busy === "save" ? "Saving…" : editingId ? "Update" : "Create draft"}
                </button>
                {editingId && (
                  <button className="btn secondary" type="button" onClick={resetForm}>
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="panel" style={{ marginTop: "1.25rem" }}>
            <h2>Emit signal</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Fan-out a market order to active subscribers linked to a paper (or live) broker
              account.
            </p>
            {published.length === 0 ? (
              <p className="muted">Publish a strategy first.</p>
            ) : (
              <form className="form" onSubmit={onEmitSignal}>
                <label>
                  Strategy
                  <select
                    value={signalForm.strategy_id}
                    onChange={(e) =>
                      setSignalForm({ ...signalForm, strategy_id: e.target.value })
                    }
                    required
                  >
                    <option value="" disabled>
                      Select strategy
                    </option>
                    {published.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.subscriber_count} subs)
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <label style={{ flex: 1 }}>
                    Symbol
                    <input
                      value={signalForm.symbol}
                      onChange={(e) =>
                        setSignalForm({ ...signalForm, symbol: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label style={{ flex: 1 }}>
                    Side
                    <select
                      value={signalForm.side}
                      onChange={(e) =>
                        setSignalForm({
                          ...signalForm,
                          side: e.target.value as SignalSide,
                        })
                      }
                    >
                      <option value="buy">Buy</option>
                      <option value="sell">Sell</option>
                    </select>
                  </label>
                  <label style={{ flex: 1 }}>
                    Quantity
                    <input
                      type="number"
                      min={0.0001}
                      step="any"
                      value={signalForm.quantity}
                      onChange={(e) =>
                        setSignalForm({ ...signalForm, quantity: e.target.value })
                      }
                      required
                    />
                  </label>
                </div>
                <button className="btn" type="submit" disabled={busy === "signal"}>
                  {busy === "signal" ? "Emitting…" : "Emit signal"}
                </button>
              </form>
            )}
            {lastSignal && (
              <div className="account-card" style={{ marginTop: "1rem" }}>
                <strong>
                  Signal {lastSignal.status} · {lastSignal.symbol} {lastSignal.side}{" "}
                  {lastSignal.quantity}
                </strong>
                <div className="muted">
                  {lastSignal.orders.length} child order(s) · client_signal_id{" "}
                  {lastSignal.client_signal_id}
                </div>
                {lastSignal.orders.map((o) => (
                  <div key={o.id} className="muted" style={{ marginTop: "0.35rem" }}>
                    {o.status} · qty {o.filled_quantity}/{o.quantity}
                    {o.average_fill_price != null ? ` @ ${o.average_fill_price}` : ""}
                    {o.error_message ? ` · ${o.error_message}` : ""}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel" style={{ marginTop: "1.25rem" }}>
            <h2>Your strategies</h2>
            {strategies.length === 0 ? (
              <p className="muted">No strategies yet.</p>
            ) : (
              <div className="account-list">
                {strategies.map((s) => (
                  <div key={s.id} className="account-card">
                    <div className="account-head">
                      <div>
                        <strong>{s.title}</strong>
                        <div className="muted">
                          {s.status} · {s.risk_level} · ${Number(s.monthly_price).toFixed(2)}/mo ·{" "}
                          {s.subscriber_count} subscribers
                        </div>
                      </div>
                      <div className="row">
                        <button className="btn secondary" onClick={() => startEdit(s)}>
                          Edit
                        </button>
                        {s.status === "published" && (
                          <button
                            className="btn secondary"
                            onClick={() =>
                              setSignalForm((prev) => ({ ...prev, strategy_id: s.id }))
                            }
                          >
                            Emit signal
                          </button>
                        )}
                        {s.status !== "published" && s.status !== "archived" && (
                          <button
                            className="btn"
                            onClick={() => publish(s.id)}
                            disabled={busy === `publish-${s.id}`}
                          >
                            {busy === `publish-${s.id}` ? "Publishing…" : "Publish"}
                          </button>
                        )}
                        {s.status === "published" && (
                          <Link className="btn secondary" href={`/marketplace/${s.id}`}>
                            View
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
