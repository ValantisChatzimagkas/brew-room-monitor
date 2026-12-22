import { CatalogNotes } from "@/components/catalog-notes";
import type { BatchDetail, Yeast } from "@/lib/api/client";
import { formatYeastRange, yeastRange } from "@/lib/yeast";

/** The batch's yeast and range; for a yeast from the catalog, also what the catalog says about the strain. */
export function BatchYeast({ batch, strain }: { batch: BatchDetail; strain?: Yeast }) {
  return (
    <div className="mb-4 text-label">
      <YeastLine batch={batch} />
      {strain && <AboutStrain strain={strain} />}
    </div>
  );
}

function AboutStrain({ strain }: { strain: Yeast }) {
  return (
    <div className="mt-3 max-w-prose">
      <h2 className="text-heading">About {strain.name}</h2>
      <CatalogNotes
        notes={strain.notes}
        styles={strain.best_for}
        sourceUrl={strain.source_url}
        sourceLabel={strain.producer}
      />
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
  if (name !== null) return <p>Yeast: {name}</p>;
  return <p className="text-muted-foreground">No yeast set</p>;
}
