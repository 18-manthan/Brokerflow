import { User } from "lucide-react";
import { cn } from "@/lib/utils";

type GuruBylineProps = {
  name?: string | null;
  className?: string;
  size?: "sm" | "md";
};

export function GuruByline({ name, className, size = "sm" }: GuruBylineProps) {
  if (!name) return null;

  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 text-muted-foreground",
        size === "sm" ? "text-sm" : "text-base",
        className
      )}
    >
      <User className={cn("shrink-0", size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden />
      <span>
        By <span className="font-medium text-foreground">{name}</span>
      </span>
    </p>
  );
}
