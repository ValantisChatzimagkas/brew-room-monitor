"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export const REFRESH_MS = 60_000;

/**
 * Re-renders the server components on an interval so readings stay current without a manual reload, and at
 * once when a hidden tab comes back, restarting the interval so a second refresh doesn't land seconds later.
 */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let id = setInterval(() => router.refresh(), REFRESH_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      clearInterval(id);
      id = setInterval(() => router.refresh(), REFRESH_MS);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);
  return null;
}
