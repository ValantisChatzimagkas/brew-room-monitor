import type { Metadata } from "next";
import { Suspense } from "react";

import { ItemListSkeleton } from "@/components/item-list";
import { LibraryCatalog } from "@/components/library-catalog";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { listHops, listYeasts } from "@/lib/api/client";
import { hopEntry, yeastEntry } from "@/lib/library";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <>
      <PageHeader title="Library" />
      <Suspense fallback={<LibrarySkeleton />}>
        <Library />
      </Suspense>
    </>
  );
}

function LibrarySkeleton() {
  return (
    <>
      <Skeleton className="mb-4 h-9 w-full max-w-sm" />
      {[0, 1].map((i) => (
        <div key={i} className="mb-10">
          <Skeleton className="mb-2 h-6 w-24" />
          <ItemListSkeleton rows={3} />
        </div>
      ))}
    </>
  );
}

async function Library() {
  const [yeasts, hops] = await Promise.all([listYeasts(), listHops()]);
  return <LibraryCatalog yeasts={yeasts.map(yeastEntry)} hops={hops.map(hopEntry)} />;
}
