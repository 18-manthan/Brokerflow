"use client";

import { useCallback, useEffect, useState } from "react";
import { CreditCard, DollarSign, Receipt } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import {
  api,
  type BillingInvoice,
  type BillingPayout,
  type FinancialReport,
  type GuruEarnings,
} from "@/lib/api";

export default function BillingPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [guruInvoices, setGuruInvoices] = useState<BillingInvoice[]>([]);
  const [earnings, setEarnings] = useState<GuruEarnings | null>(null);
  const [payouts, setPayouts] = useState<BillingPayout[]>([]);
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (authToken: string, guru: boolean) => {
    const myInvoices = await api.listBillingInvoices(authToken);
    setInvoices(myInvoices);
    const rep = await api.getBillingReport(authToken);
    setReport(rep);
    if (guru) {
      const [gi, earn, po] = await Promise.all([
        api.listGuruInvoices(authToken),
        api.getGuruEarnings(authToken),
        api.listGuruPayouts(authToken),
      ]);
      setGuruInvoices(gi);
      setEarnings(earn);
      setPayouts(po);
    }
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    const guru = user.roles.includes("GURU") || user.roles.includes("ADMIN");
    refresh(token, guru).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
    });
  }, [token, user, refresh]);

  async function requestPayout() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      await api.requestGuruPayout(authToken);
      await refresh(authToken, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payout failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading billing" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="Billing"
        description="Subscription invoices, platform commission (20%), and guru payouts. Payments use a console mock provider locally — swap for Stripe later."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {report && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <StatCard label="Paid invoices" value={report.invoices_paid} icon={Receipt} />
          <StatCard
            label="Gross revenue"
            value={`${report.currency} ${Number(report.gross_revenue).toLocaleString()}`}
            icon={DollarSign}
          />
          <StatCard
            label="Platform fees"
            value={Number(report.platform_fees).toLocaleString()}
            icon={CreditCard}
          />
        </div>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>My invoices</CardTitle>
          <CardDescription>Charges created when you subscribe to a paid strategy.</CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <EmptyState title="No invoices yet" description="Subscribe to a paid strategy to see invoices here." />
          ) : (
            <div className="space-y-3">
              {invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <p className="font-medium">{inv.strategy_title}</p>
                    <p className="text-sm text-muted-foreground">
                      {inv.currency} {Number(inv.amount_total).toFixed(2)}
                      {inv.provider_payment_id ? ` · ${inv.provider_payment_id}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(inv.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={statusBadgeVariant(inv.status)}>{inv.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {isGuru && (
        <>
          <Card className="mb-6">
            <CardHeader>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>Guru earnings</CardTitle>
                  {earnings && (
                    <CardDescription className="mt-1">
                      Available {earnings.currency} {Number(earnings.available_balance).toFixed(2)} ·
                      Lifetime {Number(earnings.lifetime_earned).toFixed(2)} ·{" "}
                      {earnings.unpaid_earnings} unpaid line(s)
                    </CardDescription>
                  )}
                </div>
                <Button
                  type="button"
                  disabled={busy || !earnings || Number(earnings.available_balance) <= 0}
                  onClick={requestPayout}
                >
                  {busy ? "Paying out…" : "Request payout"}
                </Button>
              </div>
            </CardHeader>
            {guruInvoices.length > 0 && (
              <CardContent>
                <div className="space-y-3">
                  {guruInvoices.slice(0, 10).map((inv) => (
                    <div key={inv.id} className="rounded-lg border border-border p-4">
                      <p className="font-medium">{inv.strategy_title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Your share {inv.currency} {Number(inv.guru_share).toFixed(2)} (fee{" "}
                        {Number(inv.platform_fee).toFixed(2)})
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payout history</CardTitle>
            </CardHeader>
            <CardContent>
              {payouts.length === 0 ? (
                <EmptyState title="No payouts yet" />
              ) : (
                <ul className="space-y-2 text-sm">
                  {payouts.map((p) => (
                    <li key={p.id} className="rounded-md border border-border px-3 py-2">
                      <span className="font-medium">{p.status}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {p.currency} {Number(p.amount).toFixed(2)} ·{" "}
                        {new Date(p.created_at).toLocaleString()}
                        {p.provider_ref ? ` · ${p.provider_ref}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </AppShell>
  );
}
