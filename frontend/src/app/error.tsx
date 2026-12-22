"use client";

import Link from "next/link";
import { useEffect } from "react";

import { REFRESH_MS } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { Button, buttonVariants } from "@/components/ui/button";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  // The error boundary unmounts AutoRefresh, so retry on the same interval to recover once the backend answers.
  useEffect(() => {
    const id = setInterval(() => retry(), REFRESH_MS);
    return () => clearInterval(id);
  }, [retry]);

  return (
    <>
      <PageHeader title="Something went wrong" />
      <p className="mb-4">The backend did not answer.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => retry()}>
          Retry
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Back to the Dashboard
        </Link>
      </div>
    </>
  );
}
