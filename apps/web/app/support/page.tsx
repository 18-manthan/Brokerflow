"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { api, type DisputeTicket, type User } from "@/lib/api";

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
      router.replace("/");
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
        router.replace("/");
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
      <main className="shell">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  return (
    <main className="shell">
      <AppNav showGuru={isGuru} showAdmin={isAdmin} />

      <section className="hero">
        <h1>Support</h1>
        <p className="muted">Open a dispute or support ticket. Admins triage these in the Admin console.</p>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>New ticket</h2>
        <div style={{ display: "grid", gap: "0.75rem", maxWidth: "32rem" }}>
          <input
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <textarea
            placeholder="Describe the issue…"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            disabled={busy || subject.length < 3 || body.length < 5}
            onClick={submit}
          >
            {busy ? "Sending…" : "Submit ticket"}
          </button>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Your tickets</h2>
        {tickets.length === 0 ? (
          <p className="muted">No tickets yet.</p>
        ) : (
          <ul style={{ paddingLeft: "1.25rem" }}>
            {tickets.map((t) => (
              <li key={t.id}>
                <strong>{t.subject}</strong> · {t.status} · {new Date(t.created_at).toLocaleString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
