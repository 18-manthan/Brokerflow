"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, BarChart3, Link2, Shield } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { PageTransition } from "@/components/layout/page-transition";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useAuth } from "@/contexts/auth-context";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"TRADER" | "GURU">("TRADER");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getToken()) {
      router.replace("/dashboard");
      return;
    }
    if (searchParams.get("register") === "1") {
      setMode("register");
    }
  }, [router, searchParams]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        await api.register({
          email,
          password,
          full_name: fullName,
          role,
        });
      }
      const { access_token } = await api.login({ email, password });
      await setSession(access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageTransition>
      <div className="relative min-h-screen lg:grid lg:grid-cols-2">
        <div className="absolute right-4 top-4 z-20">
          <ThemeToggle />
        </div>
        <div className="relative hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
          <Brand href="/" inverted className="relative z-10" />
          <div className="relative z-10 max-w-md space-y-8">
            <div className="space-y-4">
              <h1 className="text-4xl font-semibold tracking-tight">Welcome back</h1>
              <p className="text-base leading-relaxed text-sidebar-foreground/80">
                Sign in to manage brokers, subscriptions, and automated execution from one
                dashboard.
              </p>
            </div>
            <ul className="space-y-5">
              <li className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent/20 text-sidebar-accent">
                  <Link2 className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <p className="font-medium">Multi-broker connectivity</p>
                  <p className="mt-0.5 text-sm text-sidebar-foreground/70">
                    OAuth-linked accounts — paper trading ready today.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent/20 text-sidebar-accent">
                  <BarChart3 className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <p className="font-medium">Strategy marketplace</p>
                  <p className="mt-0.5 text-sm text-sidebar-foreground/70">
                    Subscribe to guru strategies and route signals to your broker.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent/20 text-sidebar-accent">
                  <Shield className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <p className="font-medium">Risk-first execution</p>
                  <p className="mt-0.5 text-sm text-sidebar-foreground/70">
                    Pre-trade limits and compliance checks on every order.
                  </p>
                </div>
              </li>
            </ul>
          </div>
          <Link
            href="/"
            className="relative z-10 text-sm text-sidebar-foreground/70 hover:text-sidebar-foreground"
          >
            ← Back to home
          </Link>
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_hsl(var(--sidebar-accent)/0.15),_transparent_60%)]"
            aria-hidden
          />
        </div>

        <div className="flex min-h-screen flex-col bg-background">
          <header className="flex items-center justify-between p-6 lg:justify-end">
            <Brand href="/" className="lg:hidden" />
          </header>

          <div className="flex flex-1 items-center justify-center px-6 pb-12 pt-4 lg:px-12">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-1 lg:hidden">
                <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
                <p className="text-sm text-muted-foreground">Access your Brokerflow dashboard.</p>
              </div>

              <Card className="shadow-elevated">
                <CardHeader>
                  <CardTitle>{mode === "login" ? "Sign in" : "Create account"}</CardTitle>
                  <CardDescription>
                    {mode === "login"
                      ? "Enter your credentials to access your dashboard."
                      : "Register to start linking brokers and subscribing to strategies."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={onSubmit}>
                    {mode === "register" && (
                      <>
                        <Field label="Full name">
                          <Input
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            autoComplete="name"
                          />
                        </Field>
                        <Field label="Role">
                          <Select
                            value={role}
                            onChange={(e) => setRole(e.target.value as "TRADER" | "GURU")}
                          >
                            <option value="TRADER">Trader</option>
                            <option value="GURU">Trade Guru</option>
                          </Select>
                        </Field>
                      </>
                    )}
                    <Field label="Email">
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                      />
                    </Field>
                    <Field label="Password">
                      <Input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={8}
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                      />
                    </Field>

                    {error && <Alert variant="destructive">{error}</Alert>}

                    <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                      <Button type="submit" disabled={loading} className="flex-1">
                        {loading ? (
                          "Please wait…"
                        ) : mode === "login" ? (
                          <>
                            Sign in
                            <ArrowRight className="h-4 w-4" aria-hidden />
                          </>
                        ) : (
                          "Register"
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setMode(mode === "login" ? "register" : "login");
                          setError(null);
                        }}
                      >
                        {mode === "login" ? "Need an account?" : "Have an account?"}
                      </Button>
                    </div>
                  </form>

                  <p className="mt-6 text-xs text-muted-foreground">
                    After <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.7rem]">make seed</code>:{" "}
                    trader@demo.com / guru@demo.com / admin@demo.com — password{" "}
                    <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.7rem]">demo12345</code>
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
