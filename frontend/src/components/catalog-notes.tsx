/** What a catalog says about one of its entries, with where its numbers were read. */
export function CatalogNotes({
  notes,
  styles,
  sourceUrl,
  sourceLabel,
}: {
  notes: string;
  styles: string[];
  sourceUrl: string;
  sourceLabel: string;
}) {
  return (
    <>
      <p>{notes}</p>
      <p className="text-muted-foreground">Styles: {styles.join(", ")}</p>
      <a href={sourceUrl} target="_blank" rel="noreferrer" className="underline">
        Source: {sourceLabel}
      </a>
    </>
  );
}
