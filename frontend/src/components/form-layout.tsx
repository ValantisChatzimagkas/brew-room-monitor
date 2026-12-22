"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useRef } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The one layout of a form page: a framed column under the page header, the primary action then Cancel.
 * After a failed submit it focuses the first invalid field; `errors` is that trigger, so pass something whose
 * identity changes on every failed submit (the action state). The caller keeps its own state, fields and `onSubmit`.
 */
export function FormLayout({
  onSubmit,
  pending,
  submitLabel,
  cancelHref,
  errors,
  children,
}: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
  submitLabel: string;
  cancelHref: string;
  errors: unknown;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);

  // Nothing is aria-invalid on mount, so the first run finds nothing.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  return (
    <Card className="max-w-xl">
      <CardContent>
        <form ref={form} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {children}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {submitLabel}
            </Button>
            <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
              Cancel
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Loading placeholder shaped like `FormLayout`; `header` adds the page header bars for pages whose header needs data. */
export function FormSkeleton({ fields, header }: { fields: number; header?: boolean }) {
  return (
    <>
      {header && (
        <header className="mb-8">
          <Skeleton className="mb-2 h-5 w-24" />
          <Skeleton className="h-10 w-56" />
          <Skeleton className="mt-1 h-5 w-40" />
        </header>
      )}
      <Card className="max-w-xl">
        <CardContent className="flex flex-col gap-4">
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
          <div className="flex gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-20" />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
