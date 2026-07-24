"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Ticket } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import { api, type DisputeTicket } from "@/lib/api";

export default function SupportPage() {
  const { user, token, loading, isGuru, isAdmin } = useRequireAuth();
  const [tickets, setTickets] = useState<DisputeTicket[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.listTickets(token).then(setTickets).catch(() => {
      setError("Failed to load tickets");
    });
  }, [token]);

  async function submit() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await api.createTicket(token, { subject, body, category: "dispute", priority: "medium" });
      setSubject("");
      setBody("");
      setTickets(await api.listTickets(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create ticket");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <AppShell signedIn>
        <LoadingScreen label="Loading support" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru} showAdmin={isAdmin}>
      <PageHeader
        title="Support"
        description="Open a dispute or support ticket. Admins triage these in the Admin console."
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
            New ticket
          </CardTitle>
          <CardDescription>Describe your issue and our team will review it.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid max-w-lg gap-4">
            <Field label="Subject">
              <Input
                placeholder="Brief summary of the issue"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </Field>
            <Field label="Description">
              <Textarea
                placeholder="Describe the issue…"
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
            <div>
              <Button
                type="button"
                disabled={busy || subject.length < 3 || body.length < 5}
                onClick={submit}
              >
                {busy ? "Sending…" : "Submit ticket"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-primary" aria-hidden />
            Your tickets
          </CardTitle>
        </CardHeader>
        <CardContent>
          {tickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="No tickets yet"
              description="Submit a ticket above if you need help with billing, disputes, or platform issues."
            />
          ) : (
            <ul className="divide-y divide-border">
              {tickets.map((t) => (
                <li key={t.id} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{t.subject}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(t.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={statusBadgeVariant(t.status)}>{t.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
