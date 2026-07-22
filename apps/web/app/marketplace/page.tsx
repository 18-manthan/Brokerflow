"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, Store } from "lucide-react";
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
import { Select } from "@/components/ui/select";
import { api, type RiskLevel, type Strategy } from "@/lib/api";
import { useAuth } from "@/contexts/auth-context";
import { PerformanceMetrics } from "@/components/marketplace/performance-metrics";
import { GuruByline } from "@/components/marketplace/guru-byline";

export default function MarketplacePage() {
  const { user, token, isGuru } = useAuth();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [q, setQ] = useState("");
  const [risk, setRisk] = useState<"" | RiskLevel>("");
  const [sort, setSort] = useState<"newest" | "rating" | "price">("newest");
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listMarketplaceStrategies({
        q: q || undefined,
        risk_level: risk || undefined,
        sort,
        tag: tag || undefined,
      });
      setStrategies(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load strategies");
    } finally {
      setLoading(false);
    }
  }, [q, risk, sort, tag]);

  useEffect(() => {
    load();
  }, [load]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    load();
  }

  return (
    <AppShell showGuru={isGuru} signedIn={Boolean(token)}>
      <PageHeader
        title="Strategy Marketplace"
        description="Browse published Trade Guru strategies. Filter by risk, tag, or search."
      />

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>Refine strategies by search term, risk level, sort order, or tag.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSearch}>
            <Field label="Search">
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Momentum, mean reversion…"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
              <Field label="Risk">
                <Select value={risk} onChange={(e) => setRisk(e.target.value as "" | RiskLevel)}>
                  <option value="">Any</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </Select>
              </Field>
              <Field label="Sort">
                <Select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as "newest" | "rating" | "price")}
                >
                  <option value="newest">Newest</option>
                  <option value="rating">Rating</option>
                  <option value="price">Price</option>
                </Select>
              </Field>
              <Field label="Tag">
                <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="equities" />
              </Field>
              <Button type="submit">
                <Search className="h-4 w-4" aria-hidden />
                Apply
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive" className="mb-6">
          {error}
        </Alert>
      )}

      {loading ? (
        <LoadingScreen label="Loading strategies" />
      ) : strategies.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No published strategies yet"
          description="Check back soon as Trade Gurus publish their strategies to the marketplace."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {strategies.map((s) => (
            <Link key={s.id} href={`/marketplace/${s.id}`} className="group block">
              <Card className="h-full transition-shadow hover:shadow-elevated">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="line-clamp-1 group-hover:text-primary">{s.title}</CardTitle>
                      <GuruByline name={s.guru_name} className="mt-1" />
                    </div>
                    <Badge variant={statusBadgeVariant(s.status)}>{s.status}</Badge>
                  </div>
                  <CardDescription>
                    {s.risk_level} · ${Number(s.monthly_price).toFixed(2)}/mo
                    {s.avg_rating != null && ` · ★ ${s.avg_rating}`} · {s.subscriber_count} subscribers
                    {s.automation_enabled && !s.automation_paused && " · Automated"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <PerformanceMetrics performance={s.performance} compact />
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {s.description.slice(0, 160)}
                    {s.description.length > 160 ? "…" : ""}
                  </p>
                  {s.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {s.tags.map((t) => (
                        <Badge key={t} variant="outline">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
