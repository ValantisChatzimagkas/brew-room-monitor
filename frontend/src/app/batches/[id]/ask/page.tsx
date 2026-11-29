import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AskPanel } from "@/components/ask-panel";
import { assistantAvailable, getApi } from "@/lib/api/client";
import { DATA_DISCLOSURE } from "@/lib/assistant";
import { parseId } from "@/lib/history";

export default function AskPage({ params }: PageProps<"/batches/[id]/ask">) {
  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Ask params={params} />
      </Suspense>
    </main>
  );
}

async function Ask({ params }: Pick<PageProps<"/batches/[id]/ask">, "params">) {
  const api = await getApi();
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();
  // Without a model key there is nothing to ask.
  if (!(await assistantAvailable())) notFound();
  // A foreign batch answers 404 like a missing one.
  const result = await api.GET("/api/v1/batches/{batch_id}", { params: { path: { batch_id: id } } });
  if (result.response.status === 404) notFound();
  if (result.error) throw new Error("Failed to load data from the API");
  const batch = result.data;

  return (
    <>
      <Link href={`/batches/${id}`} className="mb-4 inline-block text-sm text-muted-foreground hover:underline">
        ← {batch.name}
      </Link>
      <h1 className="text-2xl font-semibold">Ask about {batch.name}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{DATA_DISCLOSURE}</p>
      <AskPanel batchId={id} />
    </>
  );
}
