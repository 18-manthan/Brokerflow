"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type DisputeTicket,
  type HealthDashboard,
  type ModerationCase,
  type OpsUser,
  type Strategy,
  type User,
} from "@/lib/api";

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [health, setHealth] = useState<HealthDashboard | null>(null);
  const [cases, setCases] = useState<ModerationCase[]>([]);
  const [tickets, setTickets] = useState<DisputeTicket[]>([]);
  const [users, setUsers] = useState<OpsUser[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [modStrategyId, setModStrategyId] = useState("");
  const [modReason, setModReason] = useState("Needs compliance review");

  const refresh = useCallback(async (token: string) => {
    const [h, m, t, u, s] = await Promise.all([
      api.getHealthDashboard(token),
      api.listModeration(token),
      api.listTickets(token),
      api.listOpsUsers(token),
      api.listMarketplaceStrategies({ sort: "newest" }),
    ]);
    setHealth(h);
    setCases(m);
    setTickets(t);
    setUsers(u);
    setStrategies(s);
    setModStrategyId((prev) => prev || s[0]?.id || "");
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
        if (!me.roles.includes("ADMIN")) {
          setError("Admin role required");
          return;
        }
        setUser(me);
        await refresh(token);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load");
        localStorage.removeItem("hft_token");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function queueModeration() {
    const token = localStorage.getItem("hft_token");
    if (!token || !modStrategyId) return;
    const strat = strategies.find((s) => s.id === modStrategyId);
    if (!strat) return;
    setBusy("mod");
    setError(null);
    try {
      await api.createModeration(token, {
        strategy_id: strat.id,
        strategy_title: strat.title,
        guru_user_id: strat.guru_user_id,
        reason: modReason,
      });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed");
    } finally {
      setBusy(null);
    }
  }

  async function resolve(caseId: string, status: "approved" | "rejected") {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(caseId);
    try {
      await api.resolveModeration(token, caseId, { status, reviewer_note: `Marked ${status}` });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolve failed");
    } finally {
      setBusy(null);
    }
  }

  async function setTicketStatus(ticketId: string, status: string) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(ticketId);
    try {
      await api.updateTicket(token, ticketId, { status, admin_note: `Status → ${status}` });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ticket update failed");
    } finally {
      setBusy(null);
    }
  }

  async function toggleActive(u: OpsUser) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(u.id);
    try {
      await api.updateOpsUser(token, u.id, { is_active: !u.is_active });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "User update failed");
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

  if (error && !user) {
    return (
      <main className="shell">
        <AppNav />
        <p className="error">{error}</p>
      </main>
    );
  }

  return (
    <main className="shell">
      <AppNav showGuru showAdmin />

      <section className="hero">
        <h1>Admin console</h1>
        <p className="muted">
          Platform health, strategy moderation, dispute tickets, and user controls.
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Health dashboard</h2>
        {health ? (
          <>
            <p>
              Overall: <strong>{health.overall}</strong> · checked{" "}
              {new Date(health.checked_at).toLocaleString()}
            </p>
            <ul style={{ paddingLeft: "1.25rem" }}>
              {health.services.map((s) => (
                <li key={s.name}>
                  {s.name}: {s.status}
                  {s.latency_ms != null ? ` (${s.latency_ms} ms)` : ""}
                  {s.detail ? ` — ${s.detail}` : ""}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">No health data.</p>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Moderation</h2>
        <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}>
          <select value={modStrategyId} onChange={(e) => setModStrategyId(e.target.value)}>
            <option value="">Strategy…</option>
            {strategies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <input
            value={modReason}
            onChange={(e) => setModReason(e.target.value)}
            style={{ minWidth: "14rem" }}
          />
          <button type="button" className="btn" onClick={queueModeration} disabled={!modStrategyId || busy === "mod"}>
            {busy === "mod" ? "Queuing…" : "Queue review"}
          </button>
        </div>
        {cases.length === 0 ? (
          <p className="muted">No moderation cases.</p>
        ) : (
          <ul style={{ paddingLeft: "1.25rem" }}>
            {cases.map((c) => (
              <li key={c.id} style={{ marginBottom: "0.75rem" }}>
                <strong>{c.strategy_title}</strong> · {c.status} · {c.reason}
                {c.status === "pending" && (
                  <span className="row" style={{ gap: "0.5rem", marginTop: "0.35rem" }}>
                    <button type="button" className="btn" disabled={busy === c.id} onClick={() => resolve(c.id, "approved")}>
                      Approve
                    </button>
                    <button type="button" className="btn secondary" disabled={busy === c.id} onClick={() => resolve(c.id, "rejected")}>
                      Reject
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Dispute tickets</h2>
        {tickets.length === 0 ? (
          <p className="muted">No tickets yet — traders open them from Support.</p>
        ) : (
          <ul style={{ paddingLeft: "1.25rem" }}>
            {tickets.map((t) => (
              <li key={t.id} style={{ marginBottom: "0.75rem" }}>
                <strong>{t.subject}</strong> · {t.status} · {t.priority}
                <div className="muted" style={{ fontSize: "0.85rem" }}>
                  {t.body}
                </div>
                {t.status !== "closed" && (
                  <span className="row" style={{ gap: "0.5rem", marginTop: "0.35rem" }}>
                    <button type="button" className="btn secondary" onClick={() => setTicketStatus(t.id, "in_progress")}>
                      In progress
                    </button>
                    <button type="button" className="btn" onClick={() => setTicketStatus(t.id, "resolved")}>
                      Resolve
                    </button>
                    <button type="button" className="btn secondary" onClick={() => setTicketStatus(t.id, "closed")}>
                      Close
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Users</h2>
        <ul style={{ paddingLeft: "1.25rem" }}>
          {users.map((u) => (
            <li key={u.id} style={{ marginBottom: "0.5rem" }}>
              {u.full_name} ({u.email}) · {u.roles.join(", ")} ·{" "}
              {u.is_active ? "active" : "suspended"}
              <button
                type="button"
                className="btn secondary"
                style={{ marginLeft: "0.75rem" }}
                disabled={busy === u.id}
                onClick={() => toggleActive(u)}
              >
                {u.is_active ? "Suspend" : "Reactivate"}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
