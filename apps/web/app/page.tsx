"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  LineChart,
  Link2,
  Shield,
  ShoppingBag,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getToken } from "@/lib/auth";

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.45, ease: "easeOut" as const },
};

const FEATURES = [
  {
    icon: Link2,
    title: "Multi-broker connectivity",
    description: "Link paper or live accounts via OAuth. One dashboard for every brokerage.",
  },
  {
    icon: ShoppingBag,
    title: "Strategy marketplace",
    description: "Discover guru strategies, subscribe in one click, and auto-route signals.",
  },
  {
    icon: Activity,
    title: "Execution & OMS",
    description: "Orders from strategy signals land on your linked broker — full audit trail.",
  },
  {
    icon: Wallet,
    title: "Unified portfolio",
    description: "Aggregated holdings, equity curves, and CSV exports across accounts.",
  },
  {
    icon: Shield,
    title: "Risk & compliance",
    description: "Pre-trade limits, breach alerts, and a compliance ledger before every fill.",
  },
  {
    icon: Brain,
    title: "AI analytics",
    description: "Live backtests, trust scores, recommendations, and anomaly detection.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Connect your broker",
    description: "OAuth-link paper or live accounts. Your credentials stay with your broker.",
  },
  {
    step: "02",
    title: "Subscribe to a strategy",
    description: "Browse the marketplace, pick a guru strategy that matches your risk profile.",
  },
  {
    step: "03",
    title: "Execution runs on your account",
    description: "Signals flow through risk checks and OMS — trades execute in your name.",
  },
];

const FAQ = [
  {
    q: "Does Brokerflow hold my money?",
    a: "No. Brokerflow is non-custodial. Funds stay at your brokerage; we route orders via API.",
  },
  {
    q: "Which brokers are supported?",
    a: "Paper trading is live today. Live broker adapters roll out incrementally — same OAuth flow.",
  },
  {
    q: "Can I publish my own strategies?",
    a: "Yes. Register as a Trade Guru, publish strategies, set pricing, and earn via subscriptions.",
  },
  {
    q: "Is paper trading available?",
    a: "Absolutely. Link Paper Trading from your dashboard to demo the full flow risk-free.",
  },
];

export default function LandingPage() {
  const router = useRouter();

  useEffect(() => {
    if (getToken()) router.replace("/dashboard");
  }, [router]);

  return (
    <div className="min-h-screen bg-background">
      <MarketingNav />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,hsl(var(--primary)/0.18),transparent)]"
          aria-hidden
        />
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mx-auto max-w-3xl text-center"
          >
            <Badge className="mb-6">Non-custodial · Multi-broker · Strategy marketplace</Badge>
            <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl lg:leading-[1.1]">
              Automated trading across every broker —{" "}
              <span className="text-primary">you keep control</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              Connect your accounts, subscribe to Trade Guru strategies, and let execution run
              automatically. Enterprise-grade risk, portfolio, and analytics — built in.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/login">
                <Button size="lg" className="gap-2">
                  Start free
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </Link>
              <Link href="/marketplace">
                <Button size="lg" variant="outline">
                  Browse marketplace
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Product preview mock */}
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="relative mx-auto mt-16 max-w-4xl"
          >
            <div className="rounded-xl border border-border bg-card p-2 shadow-elevated">
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
                <span className="ml-2 text-xs text-muted-foreground">Brokerflow Dashboard</span>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-3">
                {[
                  { label: "Total equity", value: "$124,580", icon: TrendingUpIcon },
                  { label: "Active strategies", value: "3", icon: Sparkles },
                  { label: "Open positions", value: "12", icon: BarChart3 },
                ].map((stat) => (
                  <Card key={stat.label} className="border-border/80 shadow-none">
                    <CardContent className="flex items-center gap-3 p-4">
                      <div className="rounded-lg bg-primary/10 p-2 text-primary">
                        <stat.icon className="h-4 w-4" aria-hidden />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{stat.label}</p>
                        <p className="text-lg font-semibold">{stat.value}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Social proof strip */}
      <section className="border-b border-border bg-muted/40 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-12 gap-y-4 px-4 text-sm text-muted-foreground sm:px-6">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            10 modular services
          </span>
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            Paper trading ready
          </span>
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            Live market data
          </span>
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            Guru &amp; trader roles
          </span>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">How it works</h2>
            <p className="mt-4 text-muted-foreground">
              From broker link to automated execution in three steps — no custody, no black box.
            </p>
          </motion.div>
          <div className="mt-14 grid gap-8 md:grid-cols-3">
            {STEPS.map((item, i) => (
              <motion.div key={item.step} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.08 }}>
                <Card className="h-full border-border/80">
                  <CardHeader>
                    <span className="text-sm font-mono font-medium text-primary">{item.step}</span>
                    <CardTitle className="mt-2">{item.title}</CardTitle>
                    <CardDescription className="text-base leading-relaxed">{item.description}</CardDescription>
                  </CardHeader>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y border-border bg-muted/20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Everything you need to trade at scale
            </h2>
            <p className="mt-4 text-muted-foreground">
              Ten production modules — identity, brokers, marketplace, execution, portfolio, risk,
              notifications, billing, AI, and admin ops.
            </p>
          </motion.div>
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <motion.div key={f.title} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.05 }}>
                <Card className="h-full border-border/80 transition-shadow hover:shadow-card">
                  <CardHeader>
                    <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <f.icon className="h-5 w-5" aria-hidden />
                    </div>
                    <CardTitle>{f.title}</CardTitle>
                    <CardDescription className="text-base leading-relaxed">{f.description}</CardDescription>
                  </CardHeader>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Personas */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Built for two sides of the market</h2>
          </motion.div>
          <div className="mt-14 grid gap-8 lg:grid-cols-2">
            <motion.div {...fadeUp}>
              <Card className="h-full border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <LineChart className="h-5 w-5 text-primary" aria-hidden />
                    <CardTitle>For traders</CardTitle>
                  </div>
                  <CardDescription className="text-base leading-relaxed">
                    Link brokers, subscribe to proven strategies, monitor portfolio and risk from one
                    place. Paper trade first, go live when you&apos;re ready.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> One-click strategy subscriptions</li>
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> Real-time orders &amp; alerts</li>
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> AI backtests &amp; trust scores</li>
                  </ul>
                  <Link href="/login" className="mt-6 inline-block">
                    <Button>Start as trader</Button>
                  </Link>
                </CardContent>
              </Card>
            </motion.div>
            <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.1 }}>
              <Card className="h-full border-border">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" aria-hidden />
                    <CardTitle>For trade gurus</CardTitle>
                  </div>
                  <CardDescription className="text-base leading-relaxed">
                    Publish strategies, set monthly pricing, emit signals, and track subscriber
                    performance. Billing and payouts built in.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> Publish &amp; monetize strategies</li>
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> Signal fan-out to subscribers</li>
                    <li className="flex gap-2"><Zap className="h-4 w-4 shrink-0 text-primary" /> Earnings &amp; payout dashboard</li>
                  </ul>
                  <Link href="/login?register=1" className="mt-6 inline-block">
                    <Button variant="outline">Start as guru</Button>
                  </Link>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-border bg-muted/20 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <motion.div {...fadeUp} className="text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Frequently asked questions</h2>
          </motion.div>
          <div className="mt-12 space-y-4">
            {FAQ.map((item, i) => (
              <motion.div key={item.q} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.05 }}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{item.q}</CardTitle>
                    <CardDescription className="text-base leading-relaxed text-foreground/80">
                      {item.a}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            {...fadeUp}
            className="rounded-2xl border border-border bg-sidebar px-8 py-16 text-center text-sidebar-foreground sm:px-16"
          >
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Ready to automate your trading?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sidebar-foreground/80">
              Create a free account, link paper trading, and explore the marketplace in minutes.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/login">
                <Button size="lg" className="gap-2">
                  Get started free
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </Link>
              <Link href="/marketplace">
                <Button size="lg" variant="secondary">
                  View strategies
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}

function TrendingUpIcon({ className }: { className?: string }) {
  return <BarChart3 className={className} />;
}
