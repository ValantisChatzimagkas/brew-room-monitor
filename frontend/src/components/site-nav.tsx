"use client";

import { useSelectedLayoutSegment } from "next/navigation";

import { ToggleLink } from "@/components/toggle-link";

type Section = "dashboard" | "batches" | "recipes" | "library";

/** Header links; marks the current section. Suspends on dynamic routes, so render it inside `<Suspense>`. */
export function SiteNav() {
  const segment = useSelectedLayoutSegment();
  // Device pages are reached from the Dashboard, so they count as it; so do unmatched URLs.
  const current: Section =
    segment === "batches" || segment === "recipes" || segment === "library" ? segment : "dashboard";
  return <SiteNavLinks current={current} />;
}

/** The links alone, so the Suspense fallback can render them with nothing marked. */
export function SiteNavLinks({ current }: { current: Section | null }) {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1 sm:gap-2">
      <ToggleLink size="default" href="/" active={current === "dashboard"}>
        Dashboard
      </ToggleLink>
      <ToggleLink size="default" href="/batches" active={current === "batches"}>
        Batches
      </ToggleLink>
      <ToggleLink size="default" href="/recipes" active={current === "recipes"}>
        Recipes
      </ToggleLink>
      <ToggleLink size="default" href="/library" active={current === "library"}>
        Library
      </ToggleLink>
    </nav>
  );
}
