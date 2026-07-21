"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { getToken } from "@/lib/auth";
import {
  api,
  type AppNotification,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationPreference,
} from "@/lib/api";

const CHANNELS: NotificationChannel[] = ["in_app", "email", "sms", "push"];
const CATEGORIES: NotificationCategory[] = [
  "trade",
  "risk",
  "subscription",
  "billing",
  "system",
];

export default function NotificationsPage() {
  const { user, token, loading, isGuru } = useRequireAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreference[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async (authToken: string) => {
    const [list, count, preferences] = await Promise.all([
      api.listNotifications(authToken),
      api.notificationUnreadCount(authToken),
      api.listNotificationPreferences(authToken),
    ]);
    setItems(list);
    setUnread(count.unread);
    setPrefs(preferences);
  }, []);

  useEffect(() => {
    if (!token) return;
    refresh(token).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
    });
  }, [token, refresh]);

  const prefMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const p of prefs) {
      map.set(`${p.category}:${p.channel}`, p.enabled);
    }
    return map;
  }, [prefs]);

  async function togglePref(category: NotificationCategory, channel: NotificationChannel) {
    const authToken = getToken();
    if (!authToken) return;
    const key = `${category}:${channel}`;
    const next = !prefMap.get(key);
    setBusy(key);
    try {
      const updated = prefs.map((p) =>
        p.category === category && p.channel === channel ? { ...p, enabled: next } : p
      );
      const payload = CATEGORIES.flatMap((cat) =>
        CHANNELS.map((ch) => ({
          category: cat,
          channel: ch,
          enabled:
            cat === category && ch === channel
              ? next
              : (prefMap.get(`${cat}:${ch}`) ?? ch === "in_app"),
        }))
      );
      await api.updateNotificationPreferences(authToken, payload);
      setPrefs(
        updated.length
          ? updated.map((p) =>
              p.category === category && p.channel === channel ? { ...p, enabled: next } : p
            )
          : prefs
      );
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update preferences");
    } finally {
      setBusy(null);
    }
  }

  async function markRead(id: string) {
    const authToken = getToken();
    if (!authToken) return;
    setBusy(id);
    try {
      await api.markNotificationRead(authToken, id);
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark read");
    } finally {
      setBusy(null);
    }
  }

  async function markAll() {
    const authToken = getToken();
    if (!authToken) return;
    setBusy("all");
    try {
      await api.markAllNotificationsRead(authToken);
      await refresh(authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark all read");
    } finally {
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <AppShell showGuru={isGuru}>
        <LoadingScreen label="Loading notifications" />
      </AppShell>
    );
  }

  return (
    <AppShell showGuru={isGuru}>
      <PageHeader
        title="Notifications"
        description={`In-app inbox plus email / SMS / push preferences. Trade fills and risk blocks land here.${unread > 0 ? ` · ${unread} unread` : ""}`}
        actions={
          <Button
            variant="secondary"
            type="button"
            disabled={busy === "all" || unread === 0}
            onClick={markAll}
          >
            Mark all read
          </Button>
        }
      />

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" aria-hidden />
            Inbox
          </CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              title="No notifications yet"
              description="Emit a trade signal to generate some."
            />
          ) : (
            <div className="space-y-3">
              {items.map((n) => (
                <div
                  key={n.id}
                  className={`flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between ${
                    n.read ? "border-border opacity-70" : "border-primary/40 bg-primary/5"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{n.title}</p>
                      <Badge variant="secondary">{n.category}</Badge>
                      {!n.read && <Badge variant="default">New</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">{n.body}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  {!n.read && (
                    <Button
                      variant="secondary"
                      type="button"
                      size="sm"
                      disabled={busy === n.id}
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Channel preferences</CardTitle>
          <CardDescription>
            Email / SMS / push use console providers locally (logged server-side). Swap for
            SendGrid / Twilio / FCM later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH scope="col">Category</TH>
                {CHANNELS.map((ch) => (
                  <TH key={ch} scope="col" className="text-center">
                    {ch}
                  </TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {CATEGORIES.map((cat) => (
                <TR key={cat}>
                  <TH scope="row" className="font-semibold normal-case">
                    {cat}
                  </TH>
                  {CHANNELS.map((ch) => {
                    const key = `${cat}:${ch}`;
                    const enabled = prefMap.get(key) ?? false;
                    return (
                      <TD key={ch} className="text-center">
                        <input
                          type="checkbox"
                          checked={enabled}
                          disabled={busy === key}
                          onChange={() => togglePref(cat, ch)}
                          aria-label={`${cat} ${ch}`}
                          className="h-4 w-4 rounded border-input accent-primary"
                        />
                      </TD>
                    );
                  })}
                </TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
