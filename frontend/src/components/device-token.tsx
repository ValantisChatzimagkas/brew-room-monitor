"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const next = (key: number) => key + 1;

/**
 * A key for the component that holds a token shown once, and a function that bumps it. Re-keying that
 * component drops the token from its action state.
 */
export function useResetOnHide(): [key: number, reset: () => void] {
  const [key, setKey] = useState(0);
  // The token must never come back: Next keeps a hidden route mounted in <Activity> (this cleanup runs on
  // hide), and the browser's back/forward cache keeps the whole page (pagehide, flushed so the snapshot
  // holds no token). Empty deps: a `refresh()` that changes the page's data must not clear the token on screen.
  useLayoutEffect(() => {
    const onPageHide = () => flushSync(() => setKey(next));
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      setKey(next);
    };
  }, []);
  return [key, () => setKey(next)];
}

/** `primary` makes Copy the view's one filled button; leave it off where another button already is. */
export function DeviceToken({ token, primary }: { token: string; primary?: boolean }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");

  async function copyToken() {
    try {
      // `navigator.clipboard` is undefined outside a secure context (plain HTTP on the LAN): that throws here too.
      await navigator.clipboard.writeText(token);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <Field className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 text-heading">
        <KeyRound aria-hidden="true" className="size-5 shrink-0 text-destructive" />
        Copy this token now
      </p>
      <FieldLabel htmlFor="device-token" className="sr-only">
        Device token
      </FieldLabel>
      <p className="text-label font-medium text-destructive">
        It won&apos;t be shown again. Flash it into the device config, not into git.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="device-token"
          value={token}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 font-mono"
        />
        <Button variant={primary ? "default" : "outline"} onClick={copyToken} className="w-full sm:w-auto">
          {copy === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copy === "copied" ? "Copied" : "Copy"}
        </Button>
      </div>
      {copy === "failed" && <FieldError>Copy didn&apos;t work here. Select the token and copy it.</FieldError>}
    </Field>
  );
}
