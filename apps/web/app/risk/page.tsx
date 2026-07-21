"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertTriangle, Shield } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import {
  api,
  type ComplianceLog,
  type RegulatoryReport,
  type RiskAlert,
  type RiskRule,
  type RiskRuleType,
} from "@/lib/api";

const RULE_LABELS: Record<RiskRuleType, string> = {
  max_order_qty: "Max quantity per order",
  max_notional: "Max notional per order (USD)",
  blocked_symbol: "Blocked symbol",
};

export default function RiskPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [rules, setRules] = useState<RiskRule[]>([]);
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [logs, setLogs] = useState<ComplianceLog[]>([]);
  const [reports, setReports] = useState<RegulatoryReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [newType, setNewType] = useState<RiskRuleType>("max_order_qty");
  const [newValue, setNewValue] = useState("50");
  const [newSymbol, setNewSymbol] = useState("");

  const refresh = useCallback(async (authToken: string) => {
    const [r, a, l, rep] = await Promise.all([
      api.listRiskRules(authToken),
      api.listRiskAlerts(authToken, true),
      api.listComplianceLogs(authToken),
      api.listRiskReports(authToken),
    ]);
    setRules(r);
    setAlerts(a);
    setLogs(l.slice(0, 20));
    setReports(rep);
  }, []);

  useEffect(() => {
    if (!token) return;
    refresh(token).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
    });
  }, [token, refresh]);

  async function toggleRule(rule: RiskRule) {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(rule.id);
    try {
      await api.updateRiskRule(authToken, rule.id, { enabled: !rule.enabled });
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function onAddRule(e: FormEvent) {
    e.preventDefault();
    const authToken = getToken();
    if (!authToken) return;
    setBusy("add");
    setError(null);
    try {
      await api.createRiskRule(authToken, {
        rule_type: newType,
        value: parseFloat(newValue),
        symbol: newType === "blocked_symbol" ? newSymbol.toUpperCase() : undefined,
        label: RULE_LABELS[newType],
      });
      await refresh(authToken);
      setNewValue("50");
      setNewSymbol("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add rule");
    } finally {
      setBusy(null);
    }
  }

  async function ackAlert(alertId: string) {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(`ack-${alertId}`);
    try {
      await api.ackRiskAlert(authToken, alertId);
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ack failed");
    } finally {
      setBusy(null);
    }
  }

  async function generateReport() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy("report");
    try {
      await api.generateRiskReport(authToken, 30);
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading risk settings" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="Risk & compliance"
        description="Pre-trade limits gate every execution order. Breaches create alerts and immutable compliance logs."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {alerts.length > 0 && (
        <Card className="mb-6 border-destructive/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" aria-hidden />
              Active alerts ({alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex flex-col gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1">
                  <Badge variant="destructive">{a.severity.toUpperCase()}</Badge>
                  <p className="text-sm">{a.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  type="button"
                  disabled={busy === `ack-${a.id}`}
                  onClick={() => ackAlert(a.id)}
                >
                  Acknowledge
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" aria-hidden />
            Your risk rules
          </CardTitle>
          <CardDescription>
            Default limits apply on first visit. Execution checks these before every order.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rules.length === 0 ? (
            <p className="text-sm text-muted-foreground">Loading rules…</p>
          ) : (
            <div className="mb-6 space-y-3">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <p className="font-medium">{rule.label || RULE_LABELS[rule.rule_type]}</p>
                    <p className="text-sm text-muted-foreground">
                      {rule.rule_type}
                      {rule.symbol ? ` · ${rule.symbol}` : ""} · limit {rule.value}
                      {!rule.enabled && " · disabled"}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    type="button"
                    disabled={busy === rule.id}
                    onClick={() => toggleRule(rule)}
                  >
                    {rule.enabled ? "Disable" : "Enable"}
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form className="max-w-md space-y-4 border-t border-border pt-6" onSubmit={onAddRule}>
            <h3 className="text-sm font-semibold">Add rule</h3>
            <Field label="Type">
              <Select value={newType} onChange={(e) => setNewType(e.target.value as RiskRuleType)}>
                <option value="max_order_qty">Max order quantity</option>
                <option value="max_notional">Max notional</option>
                <option value="blocked_symbol">Blocked symbol</option>
              </Select>
            </Field>
            {newType === "blocked_symbol" && (
              <Field label="Symbol">
                <Input
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value)}
                  placeholder="TSLA"
                  required
                />
              </Field>
            )}
            <Field label={newType === "blocked_symbol" ? "Placeholder value" : "Limit value"}>
              <Input
                type="number"
                min="0"
                step="any"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" disabled={busy === "add"}>
              {busy === "add" ? "Adding…" : "Add rule"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Compliance log</CardTitle>
            <Button
              variant="secondary"
              type="button"
              disabled={busy === "report"}
              onClick={generateReport}
            >
              {busy === "report" ? "Generating…" : "Generate 30-day report"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <EmptyState title="No checks recorded yet" />
          ) : (
            <ul className="space-y-2 text-sm">
              {logs.map((log) => (
                <li key={log.id} className="rounded-md border border-border px-3 py-2">
                  <Badge variant={statusBadgeVariant(log.outcome)} className="mr-2">
                    {log.outcome}
                  </Badge>
                  <span className="text-muted-foreground">
                    {log.action} · {new Date(log.created_at).toLocaleString()}
                    {log.detail?.symbol ? ` · ${String(log.detail.symbol)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {reports.length > 0 && (
            <div className="mt-6 space-y-2 border-t border-border pt-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Recent reports
              </p>
              {reports.slice(0, 3).map((r) => (
                <p key={r.id} className="text-sm text-muted-foreground">
                  {r.report_type} · {new Date(r.created_at).toLocaleDateString()} ·{" "}
                  {String((r.payload as { total_checks?: number }).total_checks ?? 0)} checks,{" "}
                  {String((r.payload as { rejected?: number }).rejected ?? 0)} rejected
                </p>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
