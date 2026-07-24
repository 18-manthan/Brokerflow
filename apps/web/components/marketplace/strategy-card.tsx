"use client";

import Link from "next/link";
import { memo } from "react";
import { GitCompare } from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkline } from "@/components/charts/sparkline";
import { PerformanceMetrics } from "@/components/marketplace/performance-metrics";
import { GuruByline } from "@/components/marketplace/guru-byline";
import {
  ProfitOneLiner,
  ReturnBadge,
  RiskMeter,
} from "@/components/marketplace/strategy-visuals";
import type { Strategy } from "@/lib/api";
import {
  estimateReturn,
  synthesizeEquityCurve,
} from "@/lib/performance-visuals";
import { Users } from "lucide-react";

type StrategyCardProps = {
  strategy: Strategy;
  compareIds: string[];
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
};

export const StrategyCard = memo(function StrategyCard({ strategy: s, compareIds, onToggleCompare }: StrategyCardProps) {
  const estimatedReturn = estimateReturn(s.performance);
  const curve = synthesizeEquityCurve(s.id, s.performance);

  return (
    <Link href={`/marketplace/${s.id}`} className="group block">
      <Card className="h-full transition-shadow hover:shadow-elevated">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CardTitle className="line-clamp-1 group-hover:text-primary">{s.title}</CardTitle>
              <GuruByline name={s.guru_name} className="mt-1" />
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <ReturnBadge value={estimatedReturn} />
              <Badge variant={statusBadgeVariant(s.status)}>{s.status}</Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {curve.length > 1 && (
            <div className="rounded-md border border-border/60 bg-muted/20 px-2 py-1.5">
              <Sparkline
                data={curve}
                height={44}
                positive={(estimatedReturn ?? 0) >= 0}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <RiskMeter level={s.risk_level} />
            <div className="flex flex-col justify-end gap-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden />
                {s.subscriber_count} subscriber{s.subscriber_count === 1 ? "" : "s"}
              </span>
              {estimatedReturn != null && (
                <span>
                  Est. return{" "}
                  <span className="font-medium text-foreground">
                    {(estimatedReturn * 100).toFixed(1)}%
                  </span>
                </span>
              )}
            </div>
          </div>

          <CardDescription className="text-xs">
            ${Number(s.monthly_price).toFixed(2)}/mo
            {s.avg_rating != null && ` · ★ ${s.avg_rating}`}
            {s.automation_enabled && !s.automation_paused && " · Automated"}
          </CardDescription>

          <ProfitOneLiner />

          <PerformanceMetrics performance={s.performance} compact />

          <p className="line-clamp-2 text-sm text-muted-foreground">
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

          <button
            type="button"
            onClick={(e) => onToggleCompare(s.id, e)}
            className={`inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide ${
              compareIds.includes(s.id) ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <GitCompare className="h-3 w-3" aria-hidden />
            {compareIds.includes(s.id) ? "In compare" : "Compare"}
          </button>
        </CardContent>
      </Card>
    </Link>
  );
});
