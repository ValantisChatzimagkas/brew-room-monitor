import { Item, ItemContent, ItemGroup } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";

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
