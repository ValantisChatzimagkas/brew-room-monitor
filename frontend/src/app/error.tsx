"use client";

import { useEffect } from "react";

import { REFRESH_MS } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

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
      <Button variant="outline" onClick={() => retry()}>
        Retry
      </Button>
    </>
  );
}
