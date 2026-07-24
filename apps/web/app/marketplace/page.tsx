"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { GitCompare, Search, Store } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/alert";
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
import { ProfitJourneyBanner } from "@/components/marketplace/profit-journey-banner";
import { StrategyCard } from "@/components/marketplace/strategy-card";
import { TrustIndicators } from "@/components/marketplace/strategy-visuals";

export default function MarketplacePage() {
  const { user, token, isGuru } = useAuth();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [q, setQ] = useState("");
  const [risk, setRisk] = useState<"" | RiskLevel>("");
  const [sort, setSort] = useState<"newest" | "rating" | "price">("newest");
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  useEffect(() => {
    const stored = sessionStorage.getItem("compare_strategy_ids");
    if (stored) {
      try {
        const ids = JSON.parse(stored) as string[];
        if (Array.isArray(ids)) setCompareIds(ids);
      } catch {
        /* ignore */
      }
    }
  }, []);

  function toggleCompare(id: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setCompareIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 4
          ? prev
          : [...prev, id];
      sessionStorage.setItem("compare_strategy_ids", JSON.stringify(next));
      return next;
    });
  }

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
        actions={
          <Link href="/marketplace/compare" className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted">
            <GitCompare className="h-4 w-4" aria-hidden />
            Compare
          </Link>
        }
      />

      <ProfitJourneyBanner variant="journey" className="mb-6" />
      <TrustIndicators className="mb-6" />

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
            <StrategyCard
              key={s.id}
              strategy={s}
              compareIds={compareIds}
              onToggleCompare={toggleCompare}
            />
          ))}
        </div>
      )}
    </AppShell>
  );
}
