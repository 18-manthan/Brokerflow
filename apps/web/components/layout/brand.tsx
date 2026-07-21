import Link from "next/link";
import { cn } from "@/lib/utils";

export function Brand({
  href = "/dashboard",
  className,
  inverted,
}: {
  href?: string;
  className?: string;
  inverted?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 font-semibold tracking-tight transition-opacity hover:opacity-90",
        inverted ? "text-sidebar-foreground" : "text-foreground",
        className
      )}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground shadow-sm">
        B
      </span>
      <span className="text-base">Brokerflow</span>
    </Link>
  );
}
