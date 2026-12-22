import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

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
