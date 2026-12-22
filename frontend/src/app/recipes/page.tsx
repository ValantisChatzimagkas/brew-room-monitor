import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { EmptyState } from "@/components/empty-state";
import { ItemListSkeleton } from "@/components/item-list";
import { PageHeader } from "@/components/page-header";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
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
      <Suspense fallback={<ItemListSkeleton rows={4} />}>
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
    return <EmptyState title="No recipes yet" description="Recipes you save appear here." />;
  }

  return (
    <>
      {list.data.length === RECIPES_LIMIT && (
        <p className="mb-2 text-label text-muted-foreground">Showing {RECIPES_LIMIT} recipes, newest first.</p>
      )}
      <ItemGroup className="gap-2">
        {list.data.map((r) => (
          <Item key={r.id} variant="outline" role="listitem" className="relative hover:bg-muted">
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full">
                <Link href={`/recipes/${r.id}`} className="min-w-0 truncate after:absolute after:inset-0">
                  {r.name}
                </Link>
              </ItemTitle>
              <ItemDescription className="flex flex-wrap gap-x-3">
                <span className="text-label">{formatInput(r.volume_l)} L</span>
                <span className="text-label">Saved {formatAge(new Date(r.created_at), now)}</span>
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </>
  );
}
