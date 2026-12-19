import { CatalogNotes } from "@/components/catalog-notes";
import type { LibraryEntry } from "@/lib/library";

/** Both catalogs on one page, with links to jump between them. */
export function LibraryCatalog({ yeasts, hops }: { yeasts: LibraryEntry[]; hops: LibraryEntry[] }) {
  return (
    <>
      <p className="mb-6 text-sm">
        <a href="#yeasts" className="underline">
          Yeasts ({yeasts.length})
        </a>
        {" · "}
        <a href="#hops" className="underline">
          Hops ({hops.length})
        </a>
      </p>
      <CatalogSection id="yeasts" title="Yeasts" entries={yeasts} />
      <CatalogSection id="hops" title="Hops" entries={hops} />
    </>
  );
}

function CatalogSection({ id, title, entries }: { id: string; title: string; entries: LibraryEntry[] }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mb-10">
      <h2 id={`${id}-title`} className="mb-2 text-lg font-semibold">
        {title}
      </h2>
      <ul className="divide-y">
        {entries.map((entry) => (
          <li key={entry.id} className="py-4 text-sm">
            <h3 className="mb-2 text-base font-medium">{entry.name}</h3>
            <dl className="mb-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
              {entry.facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="tabular-nums">{fact.value}</dd>
                </div>
              ))}
            </dl>
            <div className="max-w-prose">
              <CatalogNotes {...entry} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
