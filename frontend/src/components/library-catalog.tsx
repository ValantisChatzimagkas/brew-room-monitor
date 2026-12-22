"use client";

import { useState } from "react";

import { CatalogNotes } from "@/components/catalog-notes";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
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
        <EmptyState title={`No yeasts or hops match “${wanted}”`}>
          <Button variant="outline" onClick={() => setQuery("")}>
            Clear filter
          </Button>
        </EmptyState>
      ) : (
        <>
          <p className="mb-6 text-label">
            <a href="#yeasts" className="underline">
              Yeasts ({shownYeasts.length})
            </a>
            {" · "}
            <a href="#hops" className="underline">
              Hops ({shownHops.length})
            </a>
          </p>
          <CatalogSection id="yeasts" title="Yeasts" entries={shownYeasts} query={wanted} onClear={() => setQuery("")} />
          <CatalogSection id="hops" title="Hops" entries={shownHops} query={wanted} onClear={() => setQuery("")} />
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
  onClear,
}: {
  id: string;
  title: string;
  entries: LibraryEntry[];
  query: string;
  onClear: () => void;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mb-10">
      <h2 id={`${id}-title`} className="mb-2 text-heading">
        {title}
      </h2>
      {entries.length === 0 && (
        <EmptyState title={`No ${id} match “${query}”`}>
          <Button variant="outline" onClick={onClear}>
            Clear filter
          </Button>
        </EmptyState>
      )}
      <ItemGroup className="gap-2">
        {entries.map((entry) => (
          <Item key={entry.id} variant="outline" role="listitem" className="text-label">
            <ItemContent className="min-w-0 gap-2">
              <ItemTitle className="max-w-full">
                <span className="min-w-0 truncate">{entry.name}</span>
              </ItemTitle>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                {entry.facts.map((fact) => (
                  <div key={fact.label} className="min-w-0">
                    <dt className="text-muted-foreground">{fact.label}</dt>
                    <dd className="tabular-nums">{fact.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="max-w-prose break-words">
                <CatalogNotes {...entry} />
              </div>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}
