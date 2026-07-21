import { Skeleton } from "@/components/ui/skeleton";

export function LoadingScreen({ label = "Loading" }: { label?: string }) {
  return (
    <div className="space-y-6 animate-fade-in" aria-live="polite" aria-busy>
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
