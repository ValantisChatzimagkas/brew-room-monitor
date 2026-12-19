"use client";

import { useState } from "react";

import { CatalogNotes } from "@/components/catalog-notes";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { filterEntries, type LibraryEntry } from "@/lib/library";

/** Both catalogs on one page, narrowed by one filter, with links to jump between them. */
export function LibraryCatalog({ yeasts, hops }: { yeasts: LibraryEntry[]; hops: LibraryEntry[] }) {
  const [query, setQuery] = useState("");
  const shownYeasts = filterEntries(yeasts, query);
  const shownHops = filterEntries(hops, query);
  const wanted = query.trim();

  return (
    <>
      <Field className="mb-4 max-w-sm">
        <FieldLabel htmlFor="library-filter">Filter by name, style or aroma</FieldLabel>
        <Input id="library-filter" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </Field>
      {shownYeasts.length === 0 && shownHops.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted-foreground">No yeasts or hops match “{wanted}”.</p>
          <Button variant="outline" onClick={() => setQuery("")}>
            Clear filter
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-6 text-sm">
            <a href="#yeasts" className="underline">
              Yeasts ({shownYeasts.length})
            </a>
            {" · "}
            <a href="#hops" className="underline">
              Hops ({shownHops.length})
            </a>
          </p>
          <CatalogSection id="yeasts" title="Yeasts" entries={shownYeasts} query={wanted} />
          <CatalogSection id="hops" title="Hops" entries={shownHops} query={wanted} />
        </>
      )}
    </>
  );
}

function CatalogSection({
  id,
  title,
  entries,
  query,
}: {
  id: string;
  title: string;
  entries: LibraryEntry[];
  query: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mb-10">
      <h2 id={`${id}-title`} className="mb-2 text-lg font-semibold">
        {title}
      </h2>
      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No {id} match “{query}”.
        </p>
      )}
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
