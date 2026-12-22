import type { Metadata } from "next";
import { Suspense } from "react";

import { LibraryCatalog } from "@/components/library-catalog";
import { PageHeader } from "@/components/page-header";
import { listHops, listYeasts } from "@/lib/api/client";
import { hopEntry, yeastEntry } from "@/lib/library";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <>
      <PageHeader title="Library" />
      <Suspense fallback={<p className="text-muted-foreground">Loading library…</p>}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  const [yeasts, hops] = await Promise.all([listYeasts(), listHops()]);
  return <LibraryCatalog yeasts={yeasts.map(yeastEntry)} hops={hops.map(hopEntry)} />;
}
