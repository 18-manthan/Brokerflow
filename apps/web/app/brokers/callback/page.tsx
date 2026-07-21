"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

function CallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [message, setMessage] = useState("Linking brokerage account…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("hft_token");
    const brokerId = localStorage.getItem("hft_link_broker");
    const code = params.get("code");
    const state = params.get("state");
    const redirectUri = `${window.location.origin}/brokers/callback`;

    if (!token) {
      router.replace("/");
      return;
    }
    if (!code || !state || !brokerId) {
      setError("Missing OAuth callback parameters. Start linking again from the dashboard.");
      return;
    }

    api
      .completeBrokerLink(token, {
        broker_id: brokerId,
        code,
        state,
        redirect_uri: redirectUri,
      })
      .then(() => {
        localStorage.removeItem("hft_link_broker");
        setMessage("Broker linked successfully. Redirecting…");
        setTimeout(() => router.replace("/dashboard"), 800);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to complete broker link");
      });
  }, [params, router]);

  return (
    <main className="shell">
      <div className="brand">
        Broker<span>flow</span>
      </div>
      <section className="hero">
        <h1>Broker linking</h1>
        {error ? <p className="error">{error}</p> : <p className="muted">{message}</p>}
        {error && (
          <button className="btn" onClick={() => router.replace("/dashboard")}>
            Back to dashboard
          </button>
        )}
      </section>
    </main>
  );
}

export default function BrokerCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <p className="muted">Linking brokerage account…</p>
        </main>
      }
    >
      <CallbackInner />
    </Suspense>
  );
}
