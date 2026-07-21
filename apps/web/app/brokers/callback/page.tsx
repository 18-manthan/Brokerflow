"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Link2, XCircle } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { PageTransition } from "@/components/layout/page-transition";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { getToken, LINK_BROKER_KEY, LOGIN_PATH } from "@/lib/auth";
import { api } from "@/lib/api";

function CallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [message, setMessage] = useState("Linking brokerage account…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getToken();
    const brokerId = localStorage.getItem(LINK_BROKER_KEY);
    const code = params.get("code");
    const state = params.get("state");
    const redirectUri = `${window.location.origin}/brokers/callback`;

    if (!token) {
      router.replace(LOGIN_PATH);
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
        localStorage.removeItem(LINK_BROKER_KEY);
        setMessage("Broker linked successfully. Redirecting…");
        setTimeout(() => router.replace("/dashboard"), 800);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to complete broker link");
      });
  }, [params, router]);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="mb-8">
        <Brand href="/dashboard" />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            {error ? (
              <XCircle className="h-6 w-6 text-destructive" aria-hidden />
            ) : message.includes("success") ? (
              <CheckCircle2 className="h-6 w-6 text-success" aria-hidden />
            ) : (
              <Link2 className="h-6 w-6 text-primary" aria-hidden />
            )}
          </div>
          <CardTitle>Broker linking</CardTitle>
          <CardDescription>
            {error ? "Something went wrong during OAuth." : "Completing your broker connection."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {error ? (
            <>
              <Alert variant="destructive">{error}</Alert>
              <Button onClick={() => router.replace("/dashboard")}>Back to dashboard</Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{message}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function BrokerCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md">
            <LoadingScreen label="Linking brokerage account" />
          </div>
        </div>
      }
    >
      <CallbackInner />
    </Suspense>
  );
}
