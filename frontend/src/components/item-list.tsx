import Link from "next/link";
import type { ReactNode } from "react";

import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/** A row of an `ItemGroup` that links to `href`: the whole row is the tap target, `title` its accessible name. */
export function LinkItem({
  href,
  title,
  description,
  actions,
}: {
  href: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Item variant="outline" role="listitem" className="relative hover:bg-muted">
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full">
          <Link href={href} className="min-w-0 truncate after:absolute after:inset-0">
            {title}
          </Link>
        </ItemTitle>
        {description !== undefined && <ItemDescription className="flex flex-wrap gap-x-3">{description}</ItemDescription>}
      </ItemContent>
      {actions !== undefined && <ItemActions>{actions}</ItemActions>}
    </Item>
  );
}

/** A row's labelled values: a muted label over its value. The caller sets the wider-screen column count (`sm:grid-cols-3`). */
export function FactList({ facts, className }: { facts: { label: string; value: string }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-2", className)}>
      {facts.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Loading placeholder shaped like a list of `Item` rows: a name bar over a muted line. */
export function ItemListSkeleton({ rows }: { rows: number }) {
  return (
    <ItemGroup className="gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <Item key={i} variant="outline" role="listitem">
          <ItemContent>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
