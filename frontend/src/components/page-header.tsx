import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

/** How every page starts: a back link on detail pages, the title, one metadata line and the page's actions. */
export function PageHeader({
  title,
  back,
  meta,
  actions,
}: {
  title: string;
  back?: { href: string; label: string };
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center text-label text-muted-foreground hover:underline">
          <ChevronLeft aria-hidden="true" className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-title">{title}</h1>
        {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
      </div>
      {meta && <p className="mt-1 text-label text-muted-foreground">{meta}</p>}
    </header>
  );
}

/** The header's footprint (back link, title, meta line) in placeholder bars, so a page's skeleton cannot drift from it. */
export function PageHeaderSkeleton() {
  return (
    <header className="mb-8">
      <Skeleton className="mb-2 h-5 w-24" />
      <Skeleton className="h-10 w-56" />
      <Skeleton className="mt-1 h-5 w-40" />
    </header>
  );
}
