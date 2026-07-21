"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type ComplianceLog,
  type RegulatoryReport,
  type RiskAlert,
  type RiskRule,
  type RiskRuleType,
  type User,
} from "@/lib/api";

const RULE_LABELS: Record<RiskRuleType, string> = {
  max_order_qty: "Max quantity per order",
  max_notional: "Max notional per order (USD)",
  blocked_symbol: "Blocked symbol",
};

export default function RiskPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [rules, setRules] = useState<RiskRule[]>([]);
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [logs, setLogs] = useState<ComplianceLog[]>([]);
  const [reports, setReports] = useState<RegulatoryReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [newType, setNewType] = useState<RiskRuleType>("max_order_qty");
  const [newValue, setNewValue] = useState("50");
  const [newSymbol, setNewSymbol] = useState("");

  const refresh = useCallback(async (token: string) => {
    const [r, a, l, rep] = await Promise.all([
      api.listRiskRules(token),
      api.listRiskAlerts(token, true),
      api.listComplianceLogs(token),
      api.listRiskReports(token),
    ]);
    setRules(r);
    setAlerts(a);
    setLogs(l.slice(0, 20));
    setReports(rep);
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
        await refresh(token);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load");
        localStorage.removeItem("hft_token");
      });
  }, [router, refresh]);

  async function toggleRule(rule: RiskRule) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(rule.id);
    try {
      await api.updateRiskRule(token, rule.id, { enabled: !rule.enabled });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function onAddRule(e: FormEvent) {
    e.preventDefault();
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("add");
    setError(null);
    try {
      await api.createRiskRule(token, {
        rule_type: newType,
        value: parseFloat(newValue),
        symbol: newType === "blocked_symbol" ? newSymbol.toUpperCase() : undefined,
        label: RULE_LABELS[newType],
      });
      await refresh(token);
      setNewValue("50");
      setNewSymbol("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add rule");
    } finally {
      setBusy(null);
    }
  }

  async function ackAlert(alertId: string) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(`ack-${alertId}`);
    try {
      await api.ackRiskAlert(token, alertId);
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ack failed");
    } finally {
      setBusy(null);
    }
  }

  async function generateReport() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("report");
    try {
      await api.generateRiskReport(token, 30);
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report failed");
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

  const isGuru = user.roles.includes("GURU") || user.roles.includes("ADMIN");

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} />

      <section className="hero">
        <h1>Risk & compliance</h1>
        <p className="muted">
          Pre-trade limits gate every execution order. Breaches create alerts and immutable
          compliance logs.
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      {alerts.length > 0 && (
        <section className="panel" style={{ marginTop: "1.5rem", borderColor: "var(--danger)" }}>
          <h2>Active alerts ({alerts.length})</h2>
          <div className="account-list">
            {alerts.map((a) => (
              <div key={a.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong style={{ color: "var(--danger)" }}>{a.severity.toUpperCase()}</strong>
                    <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                      {a.message}
                    </p>
                    <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    className="btn secondary"
                    type="button"
                    disabled={busy === `ack-${a.id}`}
                    onClick={() => ackAlert(a.id)}
                  >
                    Acknowledge
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Your risk rules</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Default limits apply on first visit. Execution checks these before every order.
        </p>

        {rules.length === 0 ? (
          <p className="muted">Loading rules…</p>
        ) : (
          <div className="account-list">
            {rules.map((rule) => (
              <div key={rule.id} className="account-card">
                <div className="account-head">
                  <div>
                    <strong>{rule.label || RULE_LABELS[rule.rule_type]}</strong>
                    <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                      {rule.rule_type}
                      {rule.symbol ? ` · ${rule.symbol}` : ""} · limit {rule.value}
                      {!rule.enabled && " · disabled"}
                    </p>
                  </div>
                  <button
                    className="btn secondary"
                    type="button"
                    disabled={busy === rule.id}
                    onClick={() => toggleRule(rule)}
                  >
                    {rule.enabled ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form className="form" style={{ marginTop: "1.25rem", maxWidth: 420 }} onSubmit={onAddRule}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Add rule</h3>
          <label>
            Type
            <select value={newType} onChange={(e) => setNewType(e.target.value as RiskRuleType)}>
              <option value="max_order_qty">Max order quantity</option>
              <option value="max_notional">Max notional</option>
              <option value="blocked_symbol">Blocked symbol</option>
            </select>
          </label>
          {newType === "blocked_symbol" && (
            <label>
              Symbol
              <input
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="TSLA"
                required
              />
            </label>
          )}
          <label>
            {newType === "blocked_symbol" ? "Placeholder value" : "Limit value"}
            <input
              type="number"
              min="0"
              step="any"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              required
            />
          </label>
          <button className="btn" type="submit" disabled={busy === "add"}>
            {busy === "add" ? "Adding…" : "Add rule"}
          </button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: "1.25rem" }}>
        <div className="account-head">
          <h2 style={{ margin: 0 }}>Compliance log</h2>
          <button className="btn secondary" type="button" disabled={busy === "report"} onClick={generateReport}>
            {busy === "report" ? "Generating…" : "Generate 30-day report"}
          </button>
        </div>
        {logs.length === 0 ? (
          <p className="muted">No checks recorded yet.</p>
        ) : (
          <ul className="position-list" style={{ marginTop: "0.75rem" }}>
            {logs.map((log) => (
              <li key={log.id}>
                <strong>{log.outcome}</strong> · {log.action} ·{" "}
                {new Date(log.created_at).toLocaleString()}
                {log.detail?.symbol ? ` · ${String(log.detail.symbol)}` : ""}
              </li>
            ))}
          </ul>
        )}

        {reports.length > 0 && (
          <div style={{ marginTop: "1rem" }}>
            <div className="muted" style={{ marginBottom: "0.5rem" }}>
              Recent reports
            </div>
            {reports.slice(0, 3).map((r) => (
              <div key={r.id} className="muted" style={{ marginBottom: "0.35rem" }}>
                {r.report_type} · {new Date(r.created_at).toLocaleDateString()} ·{" "}
                {String((r.payload as { total_checks?: number }).total_checks ?? 0)} checks,{" "}
                {String((r.payload as { rejected?: number }).rejected ?? 0)} rejected
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
