import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormSkeleton } from "@/components/form-layout";
import { PageHeader } from "@/components/page-header";
import { NewBatchForm } from "@/components/new-batch-form";
import { listStrainOptions, loadBatch } from "@/lib/api/client";
import { parseId } from "@/lib/history";
import { knownStrainId } from "@/lib/yeast";

export async function generateMetadata({ params }: PageProps<"/batches/[id]/edit">): Promise<Metadata> {
  const id = parseId((await params).id);
  const batch = id === null ? undefined : await loadBatch(id);
  if (!batch) notFound();
  return { title: `Edit ${batch.name}` };
}

export default function EditBatchPage({ params }: PageProps<"/batches/[id]/edit">) {
  return (
    <Suspense fallback={<FormSkeleton fields={5} header />}>
      <EditBatch params={params} />
    </Suspense>
  );
}

async function EditBatch({ params }: Pick<PageProps<"/batches/[id]/edit">, "params">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const batch = await loadBatch(id);
  if (!batch) notFound();
  const bound = (value: number | null | undefined) => String(value ?? "");
  const strains = await listStrainOptions();
  const editable = {
    id: batch.id,
    name: batch.name,
    startedAt: batch.started_at,
    yeastId: knownStrainId(strains, batch.yeast_id),
    yeastName: batch.yeast_name ?? "",
    yeastMin: bound(batch.yeast_min_temperature_c),
    yeastMax: bound(batch.yeast_max_temperature_c),
  };

  return (
    <>
      <PageHeader title="Edit batch" back={{ href: `/batches/${id}`, label: batch.name }} />
      {/* Cache Components keeps this route's form state across navigations; a new key after a save makes the
          form start from the stored values, not from what it showed before. */}
      <NewBatchForm key={JSON.stringify(editable)} batch={editable} strains={strains} />
    </>
  );
}
