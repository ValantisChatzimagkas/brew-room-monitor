"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Granularity } from "@/lib/history";

type Option = { value: Granularity; label: string; disabled: boolean; href: string };

/**
 * A pick stays shown while the server renders (no snap back to the old value), and a new server value, such
 * as the fallback to Auto, replaces it. The select is never remounted, so a keyboard user keeps focus across
 * arrow-key picks. The page builds each option's `href`.
 */
export function GranularitySelect({ value, options }: { value: Granularity; options: Option[] }) {
  const router = useRouter();
  const [shown, setShown] = useState(value);
  const [serverValue, setServerValue] = useState(value);
  if (value !== serverValue) {
    setServerValue(value);
    setShown(value);
  }
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="granularity" className="text-label text-muted-foreground">
        Granularity
      </Label>
      <NativeSelect
        id="granularity"
        size="sm"
        value={shown}
        onChange={(e) => {
          const chosen = options.find((o) => o.value === e.target.value);
          if (!chosen) return;
          setShown(chosen.value);
          router.replace(chosen.href);
        }}
      >
        {options.map((o) => (
          <NativeSelectOption key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
