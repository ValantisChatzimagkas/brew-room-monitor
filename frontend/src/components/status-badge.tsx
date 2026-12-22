import { Ban, CircleCheck, Hourglass, ThermometerSnowflake, ThermometerSun, WifiOff, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { DEVICE_STATUS_LABEL, lastReadingText, type DeviceStatus } from "@/lib/status";
import { YEAST_STATUS_LABEL, type YeastStatus } from "@/lib/yeast";

// Colour marks only what needs a response; the word and icon carry the meaning either way.
const TONE_CLASS = {
  plain: "text-foreground",
  stale: "text-stale",
  "out-of-range": "text-out-of-range",
} as const;

/** The one look of a status anywhere: an icon and a word, coloured only when the status needs a response. */
export function StatusBadge({
  tone,
  icon: Icon,
  children,
}: {
  tone: keyof typeof TONE_CLASS;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Badge variant="outline" className={TONE_CLASS[tone]}>
      <Icon aria-hidden />
      {children}
    </Badge>
  );
}

const YEAST_BADGE: Record<YeastStatus, { tone: keyof typeof TONE_CLASS; icon: LucideIcon }> = {
  in_range: { tone: "plain", icon: CircleCheck },
  too_warm: { tone: "out-of-range", icon: ThermometerSun },
  too_cold: { tone: "out-of-range", icon: ThermometerSnowflake },
  no_recent_data: { tone: "stale", icon: WifiOff },
};

/**
 * A running batch's yeast status, marked "From room" when it comes from room readings. No recent data also
 * says since when, from `lastReadingAt`, the batch's newest temperature reading. A `<span>` row, never a
 * `<div>`: `BatchCurrentState` places it inside a `<p>`.
 */
export function YeastStatusBadge({
  status,
  lastReadingAt,
  ambient,
  now,
}: {
  status: YeastStatus;
  lastReadingAt: string | null;
  ambient: boolean;
  now: Date;
}) {
  const { tone, icon } = YEAST_BADGE[status];
  const since =
    status === "no_recent_data" && lastReadingAt !== null
      ? lastReadingText([{ recorded_at: lastReadingAt }], now)
      : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <StatusBadge tone={tone} icon={icon}>
        {YEAST_STATUS_LABEL[status]}
      </StatusBadge>
      {ambient && <span className="text-label text-muted-foreground">From room</span>}
      {since !== null && <span className="text-label text-muted-foreground">{since}</span>}
    </span>
  );
}

const DEVICE_BADGE: Record<DeviceStatus, { tone: keyof typeof TONE_CLASS; icon: LucideIcon }> = {
  ok: { tone: "plain", icon: CircleCheck },
  stale: { tone: "stale", icon: WifiOff },
  waiting: { tone: "plain", icon: Hourglass },
  revoked: { tone: "plain", icon: Ban },
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const { tone, icon } = DEVICE_BADGE[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {DEVICE_STATUS_LABEL[status]}
    </StatusBadge>
  );
}
