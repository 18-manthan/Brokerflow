"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { api, type DisputeTicket, type User } from "@/lib/api";
import { LOGIN_PATH } from "@/lib/auth";

export default function SupportPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tickets, setTickets] = useState<DisputeTicket[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isGuru = Boolean(user && (user.roles.includes("GURU") || user.roles.includes("ADMIN")));
  const isAdmin = Boolean(user?.roles.includes("ADMIN"));

  useEffect(() => {
    const token = localStorage.getItem("hft_token");
    if (!token) {
      router.replace(LOGIN_PATH);
      return;
    }
    api
      .me(token)
      .then(async (me) => {
        setUser(me);
        setTickets(await api.listTickets(token));
      })
      .catch(() => {
        localStorage.removeItem("hft_token");
        router.replace(LOGIN_PATH);
      });
  }, [router]);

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

  if (!user) {
    return (
      <AppShell signedIn={false}>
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
