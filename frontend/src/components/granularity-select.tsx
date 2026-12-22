"use client";

import { useRouter } from "next/navigation";

import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Granularity } from "@/lib/history";

type Option = { value: Granularity; label: string; disabled: boolean; href: string };

/**
 * Uncontrolled and keyed by the server's value: a pick stays shown while the server renders, and a new
 * server value (such as the fallback to Auto) remounts it. The page builds each option's `href`.
 */
export function GranularitySelect({ value, options }: { value: Granularity; options: Option[] }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="granularity" className="text-label text-muted-foreground">
        Granularity
      </Label>
      <NativeSelect
        id="granularity"
        size="sm"
        key={value}
        defaultValue={value}
        onChange={(e) => {
          const chosen = options.find((o) => o.value === e.target.value);
          if (chosen) router.replace(chosen.href);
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
