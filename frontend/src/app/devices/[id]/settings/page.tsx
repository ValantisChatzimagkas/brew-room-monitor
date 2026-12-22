import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { EditDeviceForm } from "@/components/edit-device-form";
import { FormSkeleton } from "@/components/form-layout";
import { LocalDateTime } from "@/components/local-date-time";
import { PageHeader } from "@/components/page-header";
import { RekeyDeviceForm } from "@/components/rekey-device-form";
import { RevokeDeviceForm } from "@/components/revoke-device-form";
import type { Room } from "@/components/room-field";
import { Skeleton } from "@/components/ui/skeleton";
import { findDevice, getApi } from "@/lib/api/client";
import { NEW_ROOM } from "@/lib/devices";
import { parseId } from "@/lib/history";

export async function generateMetadata({ params }: PageProps<"/devices/[id]/settings">): Promise<Metadata> {
  const id = parseId((await params).id);
  const device = id === null ? undefined : await findDevice(id);
  if (!device) notFound();
  return { title: `${device.name} settings` };
}

export default function DeviceSettingsPage({ params }: PageProps<"/devices/[id]/settings">) {
  return (
    <Suspense
      fallback={
        <>
          <FormSkeleton fields={2} header />
          <Skeleton className="mt-8 h-32 w-full max-w-xl" />
        </>
      }
    >
      <DeviceSettings params={params} />
    </Suspense>
  );
}

async function DeviceSettings({ params }: Pick<PageProps<"/devices/[id]/settings">, "params">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const api = await getApi();
  const device = await findDevice(id);
  if (!device) notFound();
  let rooms: Room[] = [];
  // Only an ambient device's room is editable, so an in_vessel one gets no room list.
  if (device.kind === "ambient") {
    const locations = await api.GET("/api/v1/locations", { params: { query: { limit: 500 } } });
    if (locations.error) throw new Error("Failed to load data from the API");
    rooms = locations.data.map(({ id, name }) => ({ id, name }));
  }
  // A legacy ambient device without a room starts on the first room: saving needs one.
  const initialId = device.location?.id ?? rooms[0]?.id;
  const initialRoom = initialId === undefined ? NEW_ROOM : String(initialId);

  return (
    <>
      <PageHeader
        title="Settings"
        back={{ href: `/devices/${id}`, label: device.name }}
        meta={
          device.revoked_at !== null && (
            <>
              Revoked <LocalDateTime iso={device.revoked_at} />
            </>
          )
        }
      />
      <div className="grid gap-8">
        <section>
          <h2 className="mb-3 text-heading">Name and room</h2>
          <EditDeviceForm
            deviceId={id}
            kind={device.kind}
            initialName={device.name}
            initialRoom={initialRoom}
            rooms={rooms}
          />
        </section>
        <section className="grid max-w-xl gap-6 rounded-lg border border-destructive/40 p-4">
          <div>
            <h2 className="mb-2 text-heading text-destructive">Token</h2>
            <p className="mb-3 text-label text-muted-foreground">
              Re-key a device whose token was lost or that you reflash.
            </p>
            {/* Always rendered: the refresh() after a re-key clears `revoked_at`, and remounting this form would
                drop the new token on screen. */}
            <RekeyDeviceForm deviceId={id} deviceName={device.name} />
          </div>
          {device.revoked_at === null && (
            <div>
              <h2 className="mb-2 text-heading text-destructive">Revoke</h2>
              <RevokeDeviceForm deviceId={id} deviceName={device.name} />
            </div>
          )}
        </section>
      </div>
    </>
  );
}
