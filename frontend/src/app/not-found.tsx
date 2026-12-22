import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <>
      <PageHeader title="Not found" />
      {/* "isn't yours": a foreign id must look the same as a missing one. */}
      <p className="mb-4 text-muted-foreground">This page doesn&apos;t exist, or it isn&apos;t yours.</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Back to the Dashboard
      </Link>
    </>
  );
}
