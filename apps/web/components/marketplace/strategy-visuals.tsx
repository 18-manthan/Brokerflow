import { BadgeCheck, ShieldCheck, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  formatReturnPct,
  returnTone,
  riskLevelTone,
  riskLevelWidth,
} from "@/lib/performance-visuals";

export function ReturnBadge({
  value,
  className,
}: {
  value: number | null | undefined;
  className?: string;
}) {
  const tone = returnTone(value);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        tone === "positive" && "bg-success/10 text-success",
        tone === "negative" && "bg-destructive/10 text-destructive",
        tone === "neutral" && "bg-muted text-muted-foreground",
        className
      )}
    >
      {formatReturnPct(value)}
    </span>
  );
}

export function RiskMeter({ level, className }: { level: string; className?: string }) {
  const width = riskLevelWidth(level);
  const tone = riskLevelTone(level);

  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-muted-foreground">
        <span>Risk</span>
        <span className="capitalize">{level}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            tone === "success" && "bg-success",
            tone === "warning" && "bg-warning",
            tone === "destructive" && "bg-destructive"
          )}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function TrustIndicators({
  guruName,
  trustScore,
  className,
  compact = false,
}: {
  guruName?: string | null;
  trustScore?: number | null;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Badge variant="outline" className="gap-1 text-[10px] font-normal">
        <ShieldCheck className="h-3 w-3 text-success" aria-hidden />
        Non-custodial
      </Badge>
      <Badge variant="outline" className="gap-1 text-[10px] font-normal">
        <Wallet className="h-3 w-3" aria-hidden />
        Your broker, your funds
      </Badge>
      {!compact && guruName && trustScore != null && (
        <Badge variant="outline" className="gap-1 text-[10px] font-normal">
          <BadgeCheck className="h-3 w-3 text-primary" aria-hidden />
          {guruName} · Track {trustScore.toFixed(0)}
        </Badge>
      )}
    </div>
  );
}

export function ProfitOneLiner({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      <span className="text-foreground/80">How you profit:</span> Subscribe → Get signals → Orders
      in your broker account
    </p>
  );
}
