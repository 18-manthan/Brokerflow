"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Radio, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
  type RiskLevel,
  type SignalSide,
  type Strategy,
  type StrategyBacktestResult,
  type StrategyTemplate,
  type TradeSignal,
} from "@/lib/api";
import { PerformanceMetrics } from "@/components/marketplace/performance-metrics";
import { LivePriceChart } from "@/components/charts/live-price-chart-lazy";

const emptyForm = {
  title: "",
  description: "",
  rules_disclosure: "",
  risk_level: "medium" as RiskLevel,
  tags: "",
  monthly_price: "0",
  template_id: "rsi_mean_reversion",
};

const emptySignal = {
  strategy_id: "",
  symbol: "AAPL",
  side: "buy" as SignalSide,
  quantity: "1",
};

export default function GuruStrategiesPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [signalForm, setSignalForm] = useState(emptySignal);
  const [lastSignal, setLastSignal] = useState<TradeSignal | null>(null);
  const [templates, setTemplates] = useState<StrategyTemplate[]>([]);
  const [configStrategyId, setConfigStrategyId] = useState("");
  const [configTemplateId, setConfigTemplateId] = useState("rsi_mean_reversion");
  const [configParams, setConfigParams] = useState<Record<string, string>>({});
  const [automationEnabled, setAutomationEnabled] = useState(true);
  const [scheduleMinutes, setScheduleMinutes] = useState("15");
  const [backtestResult, setBacktestResult] = useState<StrategyBacktestResult | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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
    api.listStrategyTemplates().then(setTemplates).catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    if (!token || !user || !isGuru) return;
    refresh(token).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load strategies");
    });
  }, [token, user, isGuru, refresh]);

  useEffect(() => {
    const tpl = templates.find((t) => t.id === configTemplateId);
    if (!tpl) return;
    const next: Record<string, string> = {};
    for (const p of tpl.params) {
      next[p.key] = configParams[p.key] ?? String(p.default ?? "");
    }
    setConfigParams(next);
  }, [configTemplateId, templates]);

  useEffect(() => {
    if (!configStrategyId) return;
    const s = strategies.find((x) => x.id === configStrategyId);
    if (!s) return;
    if (s.template_id) setConfigTemplateId(s.template_id);
    if (s.config) {
      const cfg: Record<string, string> = {};
      for (const [k, v] of Object.entries(s.config)) cfg[k] = String(v);
      setConfigParams(cfg);
    }
    setAutomationEnabled(s.automation_enabled ?? false);
    setScheduleMinutes(String(s.schedule_minutes ?? 15));
  }, [configStrategyId, strategies]);

  async function startEdit(s: Strategy) {
    setEditingId(s.id);
    setForm({
      title: s.title,
      description: s.description,
      rules_disclosure: s.rules_disclosure,
      risk_level: s.risk_level,
      tags: (s.tags || []).join(", "),
      monthly_price: String(s.monthly_price),
      template_id: s.template_id || "rsi_mean_reversion",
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
      template_id: form.template_id,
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

  async function saveConfig(e: FormEvent) {
    e.preventDefault();
    if (!token || !configStrategyId) return;
    setBusy("config");
    setError(null);
    const tpl = templates.find((t) => t.id === configTemplateId);
    const config: Record<string, unknown> = {};
    for (const p of tpl?.params ?? []) {
      const raw = configParams[p.key] ?? "";
      if (p.type === "int") config[p.key] = parseInt(raw, 10);
      else if (p.type === "float") config[p.key] = parseFloat(raw);
      else config[p.key] = raw;
    }
    try {
      await api.updateStrategyConfig(token, configStrategyId, {
        template_id: configTemplateId,
        config,
        automation_enabled: automationEnabled,
        schedule_minutes: parseInt(scheduleMinutes, 10) || 15,
      });
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Config save failed");
    } finally {
      setBusy(null);
    }
  }

  async function runBacktest() {
    if (!token) return;
    setBusy("backtest");
    setError(null);
    const symbol = configParams.symbol || "SPY";
    const config: Record<string, unknown> = {};
    const tpl = templates.find((t) => t.id === configTemplateId);
    for (const p of tpl?.params ?? []) {
      const raw = configParams[p.key] ?? "";
      if (p.type === "int") config[p.key] = parseInt(raw, 10);
      else if (p.type === "float") config[p.key] = parseFloat(raw);
      else config[p.key] = raw;
    }
    try {
      const result = await api.backtestStrategy(token, {
        template_id: configTemplateId,
        symbol,
        config,
        days: 252,
      });
      setBacktestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backtest failed");
    } finally {
      setBusy(null);
    }
  }

  async function togglePause(s: Strategy) {
    if (!token) return;
    setBusy(`pause-${s.id}`);
    try {
      if (s.automation_paused) {
        await api.resumeStrategyAutomation(token, s.id);
      } else {
        await api.pauseStrategyAutomation(token, s.id);
      }
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pause/resume failed");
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

  if (loading || !user) {
    return (
      <AppShell showGuru>
        <LoadingScreen label="Loading publishing console" />
      </AppShell>
    );
  }

  if (!isGuru) {
    return (
      <AppShell showGuru={false}>
        <Alert variant="destructive">Guru role required</Alert>
      </AppShell>
    );
  }

  const published = strategies.filter((s) => s.status === "published");

  return (
    <AppShell showGuru>
      <PageHeader
        title="Guru Strategy Studio"
        description="Create strategies, configure automated algo rules, backtest, and publish to the marketplace."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" aria-hidden />
                {editingId ? "Edit strategy" : "New strategy"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form className="max-w-lg space-y-4" onSubmit={onSubmit}>
                <Field label="Title">
                  <Input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    required
                    minLength={3}
                  />
                </Field>
                <Field label="Description">
                  <Input
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    required
                    minLength={10}
                  />
                </Field>
                <Field label="Rules disclosure">
                  <Input
                    value={form.rules_disclosure}
                    onChange={(e) => setForm({ ...form, rules_disclosure: e.target.value })}
                    required
                    minLength={10}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Risk">
                    <Select
                      value={form.risk_level}
                      onChange={(e) =>
                        setForm({ ...form, risk_level: e.target.value as RiskLevel })
                      }
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </Select>
                  </Field>
                  <Field label="Monthly price">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.monthly_price}
                      onChange={(e) => setForm({ ...form, monthly_price: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Tags (comma-separated)">
                  <Input
                    value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    placeholder="equities, momentum"
                  />
                </Field>
                <Field label="Default template">
                  <Select
                    value={form.template_id}
                    onChange={(e) => setForm({ ...form, template_id: e.target.value })}
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={busy === "save"}>
                    {busy === "save" ? "Saving…" : editingId ? "Update" : "Create draft"}
                  </Button>
                  {editingId && (
                    <Button variant="secondary" type="button" onClick={resetForm}>
                      Cancel edit
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Automate strategy</CardTitle>
              <CardDescription>
                Pick a template, set parameters, backtest, and enable the background algo runner.
                When enabled, signals emit automatically — subscribers get orders and notifications.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {strategies.length === 0 ? (
                <EmptyState title="Create a strategy first" />
              ) : (
                <form className="max-w-2xl space-y-4" onSubmit={saveConfig}>
                  <Field label="Strategy">
                    <Select
                      value={configStrategyId}
                      onChange={(e) => setConfigStrategyId(e.target.value)}
                      required
                    >
                      <option value="" disabled>
                        Select strategy
                      </option>
                      {strategies.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} ({s.status})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Template">
                    <Select
                      value={configTemplateId}
                      onChange={(e) => setConfigTemplateId(e.target.value)}
                    >
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {templates
                      .find((t) => t.id === configTemplateId)
                      ?.params.map((p) => (
                        <Field key={p.key} label={p.label}>
                          <Input
                            value={configParams[p.key] ?? ""}
                            onChange={(e) =>
                              setConfigParams({ ...configParams, [p.key]: e.target.value })
                            }
                            required
                          />
                        </Field>
                      ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={automationEnabled}
                        onChange={(e) => setAutomationEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-input accent-primary"
                      />
                      Enable automation
                    </label>
                    <Field label="Check every (minutes)" className="w-40">
                      <Input
                        type="number"
                        min={1}
                        value={scheduleMinutes}
                        onChange={(e) => setScheduleMinutes(e.target.value)}
                      />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={busy === "config" || !configStrategyId}>
                      {busy === "config" ? "Saving…" : "Save automation config"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy === "backtest"}
                      onClick={runBacktest}
                    >
                      {busy === "backtest" ? "Running…" : "Run backtest"}
                    </Button>
                  </div>
                  {backtestResult && (
                    <div className="rounded-lg border border-border p-4 space-y-3">
                      <p className="text-sm font-medium">
                        Backtest: {backtestResult.symbol} · return{" "}
                        {(backtestResult.total_return * 100).toFixed(2)}% · {backtestResult.trade_count}{" "}
                        trades
                      </p>
                      <PerformanceMetrics
                        performance={{
                          sharpe: backtestResult.sharpe,
                          max_drawdown: backtestResult.max_drawdown,
                          win_rate: backtestResult.win_rate,
                          trust_score: Math.min(
                            100,
                            backtestResult.sharpe * 20 + (1 - backtestResult.max_drawdown) * 30
                          ),
                        }}
                      />
                    </div>
                  )}
                </form>
              )}
              {configStrategyId && token && (
                <div className="mt-8 border-t border-border pt-6">
                  <p className="mb-3 text-sm font-medium">Live chart preview</p>
                  <LivePriceChart
                    symbol={(configParams.symbol || "SPY").toUpperCase()}
                    token={token}
                    strategyId={configStrategyId}
                    templateId={configTemplateId}
                    config={Object.fromEntries(
                      Object.entries(configParams).map(([k, v]) => {
                        const tpl = templates.find((t) => t.id === configTemplateId);
                        const param = tpl?.params.find((p) => p.key === k);
                        if (param?.type === "int") return [k, parseInt(v, 10)];
                        if (param?.type === "float") return [k, parseFloat(v)];
                        return [k, v];
                      })
                    )}
                    height={360}
                    description="Strategy overlays + buy/sell markers from automated signals"
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-primary" aria-hidden />
                Emit signal
              </CardTitle>
              <CardDescription>
                Fan-out a market order to active subscribers linked to a paper (or live) broker
                account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {published.length === 0 ? (
                <EmptyState title="Publish a strategy first" />
              ) : (
                <form className="max-w-lg space-y-4" onSubmit={onEmitSignal}>
                  <Field label="Strategy">
                    <Select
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
                    </Select>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Symbol">
                      <Input
                        value={signalForm.symbol}
                        onChange={(e) =>
                          setSignalForm({ ...signalForm, symbol: e.target.value })
                        }
                        required
                      />
                    </Field>
                    <Field label="Side">
                      <Select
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
                      </Select>
                    </Field>
                    <Field label="Quantity">
                      <Input
                        type="number"
                        min={0.0001}
                        step="any"
                        value={signalForm.quantity}
                        onChange={(e) =>
                          setSignalForm({ ...signalForm, quantity: e.target.value })
                        }
                        required
                      />
                    </Field>
                  </div>
                  <Button type="submit" disabled={busy === "signal"}>
                    {busy === "signal" ? "Emitting…" : "Emit signal"}
                  </Button>
                </form>
              )}
              {lastSignal && (
                <div className="mt-6 rounded-lg border border-border p-4">
                  <p className="font-medium">
                    Signal {lastSignal.status} · {lastSignal.symbol} {lastSignal.side}{" "}
                    {lastSignal.quantity}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {lastSignal.orders.length} child order(s) · client_signal_id{" "}
                    {lastSignal.client_signal_id}
                  </p>
                  {lastSignal.orders.map((o) => (
                    <div key={o.id} className="mt-1 text-sm text-muted-foreground">
                      <Badge variant={statusBadgeVariant(o.status)} className="mr-2">
                        {o.status}
                      </Badge>
                      qty {o.filled_quantity}/{o.quantity}
                      {o.average_fill_price != null ? ` @ ${o.average_fill_price}` : ""}
                      {o.error_message ? ` · ${o.error_message}` : ""}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your strategies</CardTitle>
            </CardHeader>
            <CardContent>
              {strategies.length === 0 ? (
                <EmptyState title="No strategies yet" />
              ) : (
                <div className="space-y-3">
                  {strategies.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{s.title}</p>
                          <Badge variant={statusBadgeVariant(s.status)}>{s.status}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {s.risk_level} · ${Number(s.monthly_price).toFixed(2)}/mo ·{" "}
                          {s.subscriber_count} subscribers
                          {s.template_id && ` · ${s.template_id.replace(/_/g, " ")}`}
                          {s.automation_enabled &&
                            (s.automation_paused ? " · automation paused" : " · automated")}
                        </p>
                        {s.performance && (
                          <div className="pt-2">
                            <PerformanceMetrics performance={s.performance} compact />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" onClick={() => startEdit(s)}>
                          Edit
                        </Button>
                        {s.status === "published" && s.automation_enabled && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => togglePause(s)}
                            disabled={busy === `pause-${s.id}`}
                          >
                            {s.automation_paused ? "Resume algo" : "Pause algo"}
                          </Button>
                        )}
                        {s.status === "published" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setConfigStrategyId(s.id)}
                          >
                            Configure
                          </Button>
                        )}
                        {s.status !== "published" && s.status !== "archived" && (
                          <Button
                            size="sm"
                            onClick={() => publish(s.id)}
                            disabled={busy === `publish-${s.id}`}
                          >
                            {busy === `publish-${s.id}` ? "Publishing…" : "Publish"}
                          </Button>
                        )}
                        {s.status === "published" && (
                          <Link
                            href={`/marketplace/${s.id}`}
                            className={buttonVariants({ variant: "secondary", size: "sm" })}
                          >
                            View
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
      </Card>
    </AppShell>
  );
}
