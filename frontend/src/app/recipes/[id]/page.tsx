import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadRecipe, type RecipeDetail } from "@/lib/api/client";
import { parseId } from "@/lib/history";
import { FERMENTABLE_TYPE_LABEL, formatAmount, formatInput, formatRecipeNumbers } from "@/lib/recipe";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const id = parseId((await params).id);
  const recipe = id === null ? undefined : await loadRecipe(id);
  if (!recipe) notFound();
  return { title: recipe.name };
}

export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <Suspense fallback={<RecipeSkeleton />}>
      <RecipeView params={params} />
    </Suspense>
  );
}

function RecipeSkeleton() {
  return (
    <>
      <header className="mb-8">
        <Skeleton className="mb-2 h-5 w-24" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-1 h-5 w-40" />
      </header>
      <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-12 w-16" />
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="mt-8">
          <Skeleton className="mb-3 h-6 w-32" />
          <Skeleton className="h-32 w-full" />
        </div>
      ))}
    </>
  );
}

async function RecipeView({ params }: Pick<PageProps<"/recipes/[id]">, "params">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const recipe = await loadRecipe(id);
  if (!recipe) notFound();

  return (
    <>
      <PageHeader title={recipe.name} back={{ href: "/recipes", label: "Recipes" }} />
      <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        {formatRecipeNumbers(recipe.numbers).map(({ label, value }) => (
          <div key={label}>
            <dt className="text-label text-muted-foreground">{label}</dt>
            <dd className="text-stat tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="text-label">
        <p>Batch volume: {formatInput(recipe.volume_l)} L</p>
        {/* Optional in the generated type (the field has a default), though the API always sends it. */}
        {typeof recipe.boil_volume_l === "number" && <p>Boil volume: {formatInput(recipe.boil_volume_l)} L</p>}
        <p>Brewhouse efficiency: {formatInput(recipe.brewhouse_efficiency_pct)} %</p>
        <p>
          Yeast: {recipe.yeast.name} · {formatInput(recipe.yeast.attenuation_pct)} % attenuation
        </p>
      </div>
      <section className="mt-8">
        <h2 className="mb-3 text-heading">Fermentables</h2>
        <Fermentables additions={recipe.fermentable_additions} />
      </section>
      <section className="mt-8">
        <h2 className="mb-3 text-heading">Hops</h2>
        <Hops additions={recipe.hop_additions ?? []} />
      </section>
    </>
  );
}

function Fermentables({ additions }: { additions: RecipeDetail["fermentable_additions"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Type</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Colour</TableHead>
          <TableHead className="text-right">Yield</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {additions.map((f, i) => (
          // The list never changes and names may repeat, so the position is the key.
          <TableRow key={i}>
            <TableCell>{f.name}</TableCell>
            <TableCell>{FERMENTABLE_TYPE_LABEL[f.type]}</TableCell>
            <TableCell className="text-right tabular-nums">{formatAmount(f.amount_g)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatInput(f.color_lovibond)} °L</TableCell>
            <TableCell className="text-right tabular-nums">{formatInput(f.yield_pct)} %</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Hops({ additions }: { additions: NonNullable<RecipeDetail["hop_additions"]> }) {
  if (additions.length === 0) return <p className="text-muted-foreground">No hop additions.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Alpha acid</TableHead>
          <TableHead className="text-right">Boil time</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {additions.map((h, i) => (
          <TableRow key={i}>
            <TableCell>{h.name}</TableCell>
            <TableCell className="text-right tabular-nums">{formatAmount(h.amount_g)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatInput(h.alpha_acid_pct)} %</TableCell>
            <TableCell className="text-right tabular-nums">{formatInput(h.boil_time_min)} min</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
