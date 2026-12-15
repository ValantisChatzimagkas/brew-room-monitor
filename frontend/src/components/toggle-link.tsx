import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";

// No "use client": the server layout calls `toggleClass`, which a client module couldn't export to it.

/** The look of a selected or unselected choice; never filled, so it can't pass for the page's main action. */
export function toggleClass(active: boolean): string {
  return active
    ? buttonVariants({ variant: "secondary", size: "sm" })
    : buttonVariants({ variant: "ghost", size: "sm", className: "text-muted-foreground" });
}

/** A link that is one of a set of choices (section, range, period, granularity). */
export function ToggleLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={toggleClass(active)}>
      {children}
    </Link>
  );
}
