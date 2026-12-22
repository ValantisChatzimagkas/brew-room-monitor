"use client";

import { type FormEvent, startTransition, useActionState, useState } from "react";

import { updateDevice } from "@/app/devices/[id]/settings/actions";
import { FormLayout } from "@/components/form-layout";
import { type Room, RoomField } from "@/components/room-field";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { invalidProps } from "@/lib/form";

/** Form that renames a device and, for an ambient one, moves it to another room. Typed values survive an error. */
export function EditDeviceForm({
  deviceId,
  kind,
  initialName,
  initialRoom,
  rooms,
}: {
  deviceId: number;
  kind: "ambient" | "in_vessel";
  initialName: string;
  initialRoom: string;
  rooms: Room[];
}) {
  const [name, setName] = useState(initialName);
  const [room, setRoom] = useState(initialRoom);
  const [newRoom, setNewRoom] = useState("");
  const [state, formAction, pending] = useActionState(updateDevice.bind(null, deviceId), { errors: {} });
  const { errors } = state;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => formAction({ name, room, newRoom }));
  }

  return (
    <FormLayout
      onSubmit={submit}
      pending={pending}
      submitLabel="Save"
      cancelHref={`/devices/${deviceId}`}
      errors={state}
    >
      <Field data-invalid={errors.name !== undefined || undefined}>
        <FieldLabel htmlFor="device-name">Name</FieldLabel>
        <Input
          id="device-name"
          value={name}
          maxLength={64}
          onChange={(e) => setName(e.target.value)}
          {...invalidProps(errors.name && "device-name-error")}
        />
        <FieldError id="device-name-error">{errors.name}</FieldError>
      </Field>
      {kind === "ambient" && (
        <RoomField
          rooms={rooms}
          room={room}
          onRoomChange={setRoom}
          newRoom={newRoom}
          onNewRoomChange={setNewRoom}
          errors={errors}
        />
      )}
      <FieldError>{errors.form}</FieldError>
    </FormLayout>
  );
}
