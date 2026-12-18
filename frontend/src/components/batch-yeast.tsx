import type { BatchDetail, Yeast } from "@/lib/api/client";
import { formatDuration } from "@/lib/time";
import { formatYeastRange, yeastRange, yeastSplit } from "@/lib/yeast";

/**
 * The batch's yeast and, when it has a range, the time its readings spent below / inside / above it; for a
 * yeast from the catalog, also what the catalog says about the strain.
 */
export function BatchYeast({ batch, strain }: { batch: BatchDetail; strain?: Yeast }) {
  return (
    <div className="mb-4 text-sm">
      <YeastLine batch={batch} />
      {batch.yeast_fit !== null && (
        <p className="tabular-nums">
          {yeastSplit(batch.yeast_fit).map((item, i) => (
            <span key={item.label}>
              {i > 0 && " · "}
              <span className={item.flagged ? "font-medium text-out-of-range" : undefined}>
                {formatDuration(item.seconds)} {item.label}
              </span>
            </span>
          ))}
        </p>
      )}
      {strain && <AboutStrain strain={strain} />}
    </div>
  );
}

function AboutStrain({ strain }: { strain: Yeast }) {
  return (
    <div className="mt-3 max-w-prose">
      <h2 className="font-medium">About {strain.name}</h2>
      <p>{strain.notes}</p>
      <p className="text-muted-foreground">Styles: {strain.best_for.join(", ")}</p>
      <a href={strain.source_url} target="_blank" rel="noreferrer" className="underline">
        Source: {strain.producer}
      </a>
    </div>
  );
}

function YeastLine({ batch }: { batch: BatchDetail }) {
  // Optional in the generated type (the fields have defaults), though the API always sends them.
  const name = batch.yeast_name ?? null;
  const range = yeastRange(batch);
  if (range !== null) {
    return (
      <p>
        Yeast: {name ?? "unnamed"} · {formatYeastRange(range)}
      </p>
    );
  }
  if (name !== null) return <p>Yeast: {name} · no temperature range set</p>;
  return <p className="text-muted-foreground">No yeast set</p>;
}
