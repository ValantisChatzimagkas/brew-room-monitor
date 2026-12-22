import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getApi } from "@/lib/api/client";
import { formatInput } from "@/lib/recipe";
import { formatAge } from "@/lib/time";

// The route's max; an older recipe beyond it is not listed.
const RECIPES_LIMIT = 500;

export const metadata: Metadata = { title: "Recipes" };

export default function RecipesPage() {
  return (
    <>
      <PageHeader title="Recipes" />
      <Suspense fallback={<p className="text-muted-foreground">Loading recipes…</p>}>
        <RecipeList />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

async function RecipeList() {
  const api = await getApi(); // must come before new Date(): it opts the render out of prerendering
  const now = new Date();
  const list = await api.GET("/api/v1/recipes", { params: { query: { limit: RECIPES_LIMIT } } });
  if (list.error) throw new Error("Failed to load data from the API");

  // No action to offer: the UI cannot create a recipe yet.
  if (list.data.length === 0) {
    return <p className="text-muted-foreground">No recipes yet. Recipes you save appear here.</p>;
  }

  return (
    <>
      {list.data.length === RECIPES_LIMIT && (
        <p className="mb-2 text-label text-muted-foreground">Showing {RECIPES_LIMIT} recipes, newest first.</p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Recipe</TableHead>
            <TableHead>Batch volume</TableHead>
            <TableHead>Saved</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.data.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <Link href={`/recipes/${r.id}`} className="hover:underline">
                  {r.name}
                </Link>
              </TableCell>
              <TableCell>{formatInput(r.volume_l)} L</TableCell>
              <TableCell>{formatAge(new Date(r.created_at), now)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
