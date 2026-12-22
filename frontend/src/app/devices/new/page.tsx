import type { Metadata } from "next";
import { Suspense } from "react";

import { FormSkeleton } from "@/components/form-layout";
import { PageHeader } from "@/components/page-header";
import { RegisterDeviceForm } from "@/components/register-device-form";
import { getApi } from "@/lib/api/client";

export const metadata: Metadata = { title: "Register a device" };

export default function NewDevicePage() {
  return (
    <>
      <PageHeader title="Register a device" back={{ href: "/", label: "Dashboard" }} />
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <NewDevice />
      </Suspense>
    </>
  );
}

async function NewDevice() {
  const api = await getApi();
  const locations = await api.GET("/api/v1/locations", { params: { query: { limit: 500 } } });
  if (locations.error) throw new Error("Failed to load data from the API");
  return <RegisterDeviceForm rooms={locations.data.map(({ id, name }) => ({ id, name }))} />;
}
