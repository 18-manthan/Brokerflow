"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { api, type ExecutionOrder, type User } from "@/lib/api";

export default function OrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<ExecutionOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (authToken: string) => {
    const list = await api.listMyOrders(authToken);
    setOrders(list);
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

  async function reload() {
    const authToken = localStorage.getItem("hft_token");
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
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
        <h1>My orders</h1>
        <p>Execution orders from strategy signals routed to your linked broker account.</p>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="panel">
        <div className="row" style={{ marginBottom: "1rem" }}>
          <button className="btn secondary" onClick={reload} disabled={busy}>
            {busy ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="muted">No execution orders yet. Subscribe to a strategy with a linked broker.</p>
        ) : (
          <div className="account-list">
            {orders.map((o) => (
              <div key={o.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong>
                      {o.symbol} · {o.side.toUpperCase()} {o.quantity}
                    </strong>
                    <div className="muted">
                      {o.status} · {o.type}
                      {o.average_fill_price != null
                        ? ` · fill @ ${o.average_fill_price}`
                        : ""}
                      {" · "}
                      filled {o.filled_quantity}
                    </div>
                    <div className="muted" style={{ marginTop: "0.25rem" }}>
                      client_order_id {o.client_order_id}
                      {o.broker_order_id ? ` · broker ${o.broker_order_id}` : ""}
                    </div>
                    {o.error_message && (
                      <div className="error" style={{ marginTop: "0.35rem" }}>
                        {o.error_message}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
