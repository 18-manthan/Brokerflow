"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Shield, Ticket, Users } from "lucide-react";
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
  type DisputeTicket,
  type HealthDashboard,
  type ModerationCase,
  type OpsUser,
  type Strategy,
} from "@/lib/api";

export default function AdminPage() {
  const { user, token, loading, isAdmin } = useRequireAuth();
  const [health, setHealth] = useState<HealthDashboard | null>(null);
  const [cases, setCases] = useState<ModerationCase[]>([]);
  const [tickets, setTickets] = useState<DisputeTicket[]>([]);
  const [users, setUsers] = useState<OpsUser[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [modStrategyId, setModStrategyId] = useState("");
  const [modReason, setModReason] = useState("Needs compliance review");

  const refresh = useCallback(async (authToken: string) => {
    const [h, m, t, u, s] = await Promise.all([
      api.getHealthDashboard(authToken),
      api.listModeration(authToken),
      api.listTickets(authToken),
      api.listOpsUsers(authToken),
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
    if (!token || !user || !isAdmin) return;
    refresh(token).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
    });
  }, [token, user, isAdmin, refresh]);

  async function queueModeration() {
    const authToken = getToken();
    if (!authToken || !modStrategyId) return;
    const strat = strategies.find((s) => s.id === modStrategyId);
    if (!strat) return;
    setBusy("mod");
    setError(null);
    try {
      await api.createModeration(authToken, {
        strategy_id: strat.id,
        strategy_title: strat.title,
        guru_user_id: strat.guru_user_id,
        reason: modReason,
      });
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed");
    } finally {
      setBusy(null);
    }
  }

  async function resolve(caseId: string, status: "approved" | "rejected") {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(caseId);
    try {
      await api.resolveModeration(authToken, caseId, { status, reviewer_note: `Marked ${status}` });
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolve failed");
    } finally {
      setBusy(null);
    }
  }

  async function setTicketStatus(ticketId: string, status: string) {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(ticketId);
    try {
      await api.updateTicket(authToken, ticketId, { status, admin_note: `Status → ${status}` });
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ticket update failed");
    } finally {
      setBusy(null);
    }
  }

  async function toggleActive(u: OpsUser) {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(u.id);
    try {
      await api.updateOpsUser(authToken, u.id, { is_active: !u.is_active });
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "User update failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru showAdmin>
        <LoadingScreen label="Loading admin console" />
      </AppShell>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Access denied</CardTitle>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive">Admin role required</Alert>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <AppShell showGuru showAdmin>
      <PageHeader
        title="Admin console"
        description="Platform health, strategy moderation, dispute tickets, and user controls."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" aria-hidden />
            Health dashboard
          </CardTitle>
        </CardHeader>
        <CardContent>
          {health ? (
            <>
              <p className="mb-4 text-sm">
                Overall:{" "}
                <Badge variant={statusBadgeVariant(health.overall)}>{health.overall}</Badge>
                <span className="ml-2 text-muted-foreground">
                  · checked {new Date(health.checked_at).toLocaleString()}
                </span>
              </p>
              <ul className="space-y-2 text-sm">
                {health.services.map((s) => (
                  <li key={s.name} className="rounded-md border border-border px-3 py-2">
                    <span className="font-medium">{s.name}</span>
                    <Badge variant={statusBadgeVariant(s.status)} className="ml-2">
                      {s.status}
                    </Badge>
                    {s.latency_ms != null && (
                      <span className="text-muted-foreground"> ({s.latency_ms} ms)</span>
                    )}
                    {s.detail && <span className="text-muted-foreground"> — {s.detail}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title="No health data" />
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" aria-hidden />
            Moderation
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <Field label="Strategy" className="min-w-[12rem] flex-1">
              <Select value={modStrategyId} onChange={(e) => setModStrategyId(e.target.value)}>
                <option value="">Strategy…</option>
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reason" className="min-w-[14rem] flex-1">
              <Input value={modReason} onChange={(e) => setModReason(e.target.value)} />
            </Field>
            <Button
              type="button"
              onClick={queueModeration}
              disabled={!modStrategyId || busy === "mod"}
            >
              {busy === "mod" ? "Queuing…" : "Queue review"}
            </Button>
          </div>
          {cases.length === 0 ? (
            <EmptyState title="No moderation cases" />
          ) : (
            <ul className="space-y-4">
              {cases.map((c) => (
                <li key={c.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{c.strategy_title}</p>
                    <Badge variant={statusBadgeVariant(c.status)}>{c.status}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{c.reason}</p>
                  {c.status === "pending" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy === c.id}
                        onClick={() => resolve(c.id, "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy === c.id}
                        onClick={() => resolve(c.id, "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-primary" aria-hidden />
            Dispute tickets
          </CardTitle>
          <CardDescription>Traders open these from Support.</CardDescription>
        </CardHeader>
        <CardContent>
          {tickets.length === 0 ? (
            <EmptyState title="No tickets yet" description="Traders open them from Support." />
          ) : (
            <ul className="space-y-4">
              {tickets.map((t) => (
                <li key={t.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{t.subject}</p>
                    <Badge variant={statusBadgeVariant(t.status)}>{t.status}</Badge>
                    <Badge variant="outline">{t.priority}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.body}</p>
                  {t.status !== "closed" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setTicketStatus(t.id, "in_progress")}
                      >
                        In progress
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setTicketStatus(t.id, "resolved")}
                      >
                        Resolve
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setTicketStatus(t.id, "closed")}
                      >
                        Close
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" aria-hidden />
            Users
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {users.map((u) => (
              <li
                key={u.id}
                className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm">
                  <span className="font-medium">{u.full_name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    ({u.email}) · {u.roles.join(", ")} ·{" "}
                  </span>
                  <Badge variant={u.is_active ? "success" : "destructive"}>
                    {u.is_active ? "active" : "suspended"}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy === u.id}
                  onClick={() => toggleActive(u)}
                >
                  {u.is_active ? "Suspend" : "Reactivate"}
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </AppShell>
  );
}
