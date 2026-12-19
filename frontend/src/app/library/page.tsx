import { Suspense } from "react";

import { LibraryCatalog } from "@/components/library-catalog";
import { listHops, listYeasts } from "@/lib/api/client";
import { hopEntry, yeastEntry } from "@/lib/library";

export default function LibraryPage() {
  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <h1 className="mb-6 text-2xl font-semibold">Library</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading library…</p>}>
        <Library />
      </Suspense>
    </main>
  );
}

async function Library() {
  const [yeasts, hops] = await Promise.all([listYeasts(), listHops()]);
  return <LibraryCatalog yeasts={yeasts.map(yeastEntry)} hops={hops.map(hopEntry)} />;
}
