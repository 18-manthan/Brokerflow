"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import {
  api,
  type AppNotification,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationPreference,
  type User,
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
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreference[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async (token: string) => {
    const [list, count, preferences] = await Promise.all([
      api.listNotifications(token),
      api.notificationUnreadCount(token),
      api.listNotificationPreferences(token),
    ]);
    setItems(list);
    setUnread(count.unread);
    setPrefs(preferences);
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

  const prefMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const p of prefs) {
      map.set(`${p.category}:${p.channel}`, p.enabled);
    }
    return map;
  }, [prefs]);

  async function togglePref(category: NotificationCategory, channel: NotificationChannel) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    const key = `${category}:${channel}`;
    const next = !prefMap.get(key);
    setBusy(key);
    try {
      const updated = prefs.map((p) =>
        p.category === category && p.channel === channel ? { ...p, enabled: next } : p
      );
      // Ensure we send all prefs with this one flipped
      const payload = CATEGORIES.flatMap((cat) =>
        CHANNELS.map((ch) => ({
          category: cat,
          channel: ch,
          enabled:
            cat === category && ch === channel
              ? next
              : (prefMap.get(`${cat}:${ch}`) ?? (ch === "in_app")),
        }))
      );
      await api.updateNotificationPreferences(token, payload);
      setPrefs(
        updated.length
          ? updated.map((p) =>
              p.category === category && p.channel === channel ? { ...p, enabled: next } : p
            )
          : prefs
      );
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update preferences");
    } finally {
      setBusy(null);
    }
  }

  async function markRead(id: string) {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy(id);
    try {
      await api.markNotificationRead(token, id);
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark read");
    } finally {
      setBusy(null);
    }
  }

  async function markAll() {
    const token = localStorage.getItem("hft_token");
    if (!token) return;
    setBusy("all");
    try {
      await api.markAllNotificationsRead(token);
      await refresh(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mark all read");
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
        <h1>Notifications</h1>
        <p className="muted">
          In-app inbox plus email / SMS / push preferences. Trade fills and risk blocks land here.
          {unread > 0 ? ` · ${unread} unread` : ""}
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <div className="account-head">
          <h2 style={{ margin: 0 }}>Inbox</h2>
          <button className="btn secondary" type="button" disabled={busy === "all" || unread === 0} onClick={markAll}>
            Mark all read
          </button>
        </div>
        {items.length === 0 ? (
          <p className="muted">No notifications yet. Emit a trade signal to generate some.</p>
        ) : (
          <div className="account-list" style={{ marginTop: "1rem" }}>
            {items.map((n) => (
              <div
                key={n.id}
                className="account-card"
                style={{ opacity: n.read ? 0.7 : 1, borderColor: n.read ? undefined : "var(--accent)" }}
              >
                <div className="account-head">
                  <div>
                    <strong>{n.title}</strong>
                    <span className="chip" style={{ marginLeft: "0.5rem" }}>
                      {n.category}
                    </span>
                    {!n.read && (
                      <span className="badge-working" style={{ marginLeft: "0.5rem" }}>
                        New
                      </span>
                    )}
                    <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                      {n.body}
                    </p>
                    <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  {!n.read && (
                    <button
                      className="btn secondary"
                      type="button"
                      disabled={busy === n.id}
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" style={{ marginTop: "1.25rem" }}>
        <h2>Channel preferences</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Email / SMS / push use console providers locally (logged server-side). Swap for
          SendGrid / Twilio / FCM later.
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "0.5rem" }}>Category</th>
                {CHANNELS.map((ch) => (
                  <th key={ch} style={{ textAlign: "center", padding: "0.5rem" }}>
                    {ch}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((cat) => (
                <tr key={cat} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: "0.65rem 0.5rem", fontWeight: 600 }}>{cat}</td>
                  {CHANNELS.map((ch) => {
                    const key = `${cat}:${ch}`;
                    const enabled = prefMap.get(key) ?? false;
                    return (
                      <td key={ch} style={{ textAlign: "center", padding: "0.5rem" }}>
                        <input
                          type="checkbox"
                          checked={enabled}
                          disabled={busy === key}
                          onChange={() => togglePref(cat, ch)}
                          aria-label={`${cat} ${ch}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
