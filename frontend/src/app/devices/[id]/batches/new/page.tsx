import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { FormSkeleton } from "@/components/form-layout";
import { PageHeader } from "@/components/page-header";
import { NewBatchForm } from "@/components/new-batch-form";
import { buttonVariants } from "@/components/ui/button";
import { findDevice, getApi, listStrainOptions } from "@/lib/api/client";
import { blockingBatch, parseId } from "@/lib/history";

export const metadata: Metadata = { title: "Start a batch" };

export default function NewBatchPage({ params }: PageProps<"/devices/[id]/batches/new">) {
  return (
    <Suspense fallback={<FormSkeleton fields={5} header />}>
      <NewBatch params={params} />
    </Suspense>
  );
}

async function NewBatch({ params }: Pick<PageProps<"/devices/[id]/batches/new">, "params">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const api = await getApi();
  const device = await findDevice(id);
  if (!device) notFound();
  const list = await api.GET("/api/v1/batches", { params: { query: { device_id: id, limit: 500 } } });
  if (list.error) throw new Error("Failed to load data from the API");
  const blocking = blockingBatch(list.data);
  const strains = await listStrainOptions();

  return (
    <>
      <PageHeader title="Start a batch" back={{ href: `/devices/${id}`, label: device.name }} />
      {device.revoked_at !== null ? (
        <EmptyState title="This device is revoked" description="A revoked device can't start a batch." />
      ) : blocking?.ended_at === null ? (
        <EmptyState title="A batch is already running on this device" description={`${blocking.name} runs until you end it.`}>
          <Link href={`/batches/${blocking.id}`} className={buttonVariants({ variant: "outline" })}>
            Open {blocking.name}
          </Link>
        </EmptyState>
      ) : (
        <NewBatchForm deviceId={id} strains={strains} />
      )}
    </>
  );
}
