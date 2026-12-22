import { Skeleton } from "@/components/ui/skeleton";

/** One current reading: label, large value with a small unit, optional age. Place it inside a `<dl>`. */
export function StatTile({
  label,
  value,
  unit,
  caption,
  dimmed,
}: {
  label: string;
  value: string;
  unit?: string;
  caption?: string;
  dimmed?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className={`text-stat tabular-nums ${dimmed ? "text-muted-foreground" : ""}`}>
        {value}
        {unit !== undefined && <span className="ml-1 text-label text-muted-foreground">{unit}</span>}
      </dd>
      {caption !== undefined && <dd className="text-label text-muted-foreground">{caption}</dd>}
    </div>
  );
}

/** The tile's footprint (label line, value line) in placeholder bars, so a skeleton cannot drift from it. */
export function StatTileSkeleton() {
  return (
    <div className="min-w-0">
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-8 w-24" />
    </div>
  );
}
