"use client";

import Link from "next/link";
import { type FormEvent, startTransition, useActionState, useMemo, useState } from "react";

import { editBatch } from "@/app/batches/[id]/edit/actions";
import { type NewBatchState, startBatch } from "@/app/devices/[id]/batches/new/actions";
import { FormLayout, FormSkeleton } from "@/components/form-layout";
import { useHydrated } from "@/components/local-date-time";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { invalidProps } from "@/lib/form";
import { localInputToUtc, toLocalInput } from "@/lib/time";
import { pickStrain, renameYeast, type StrainOption, type YeastFields } from "@/lib/yeast";

/** A stored batch's editable fields; `startedAt` is UTC ISO, the others are input values. */
export type EditableBatch = {
  id: number;
  name: string;
  startedAt: string;
} & YeastFields;
/** No result to show: the form's initial state, and what a dismissed result displays as. */
const NO_RESULT: NewBatchState = { errors: {}, conflict: null };
type Props = { strains: StrainOption[] } & ({ deviceId: number } | { batch: EditableBatch });

/**
 * Form for a new batch on a device, its start time defaulting to now, or, given `batch`, for editing that
 * batch. Times are in the browser's local time.
 */
export function NewBatchForm(props: Props) {
  // The server's time zone isn't the user's, so the fields (and "now") render only after hydration.
  const hydrated = useHydrated();
  if (!hydrated) return <FormSkeleton fields={5} />;
  return <HydratedForm {...props} />;
}

function HydratedForm(props: Props) {
  const batch = "batch" in props ? props.batch : null;
  const [name, setName] = useState(batch?.name ?? "");
  const [start, setStart] = useState(() => toLocalInput(batch ? new Date(batch.startedAt) : new Date()));
  const [yeast, setYeast] = useState<YeastFields>({
    yeastId: batch?.yeastId ?? "",
    yeastName: batch?.yeastName ?? "",
    yeastMin: batch?.yeastMin ?? "",
    yeastMax: batch?.yeastMax ?? "",
  });
  const [startError, setStartError] = useState<string | null>(null);
  // Bumped on a failed start-time check so a repeated identical client error still moves focus again.
  const [submitAttempt, setSubmitAttempt] = useState(0);
  const action = "batch" in props ? editBatch.bind(null, props.batch.id) : startBatch.bind(null, props.deviceId);
  const [state, formAction, pending] = useActionState(action, NO_RESULT);
  // A failed client check never reaches the server, so the previous result isn't about this submit: hide it
  // until the next result arrives, or its old errors would keep focus on a field that is now valid.
  const [dismissed, setDismissed] = useState<NewBatchState | null>(null);
  const { errors, conflict } = state === dismissed ? NO_RESULT : state;
  const focusTrigger = useMemo(() => ({ state, submitAttempt }), [state, submitAttempt]);
  const startReason = startError ?? errors.startedAt;
  const ended = conflict !== null && conflict.endedAt !== null ? conflict.endedAt : null;
  const conflictLink = conflict && (
    <Link href={`/batches/${conflict.id}`} className="underline">
      {conflict.name}
    </Link>
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const utc = localInputToUtc(start);
    setStartError(utc === null ? "Enter a valid start time." : null);
    if (utc === null) {
      setDismissed(state);
      setSubmitAttempt((n) => n + 1);
    }
    if (utc !== null) startTransition(() => formAction({ name, startedAt: utc, ...yeast }));
  }

  return (
    <FormLayout
      onSubmit={submit}
      pending={pending}
      submitLabel={batch ? "Save" : "Start batch"}
      cancelHref={"batch" in props ? `/batches/${props.batch.id}` : `/devices/${props.deviceId}`}
      errors={focusTrigger}
    >
      <Field data-invalid={errors.name !== undefined || undefined}>
        <FieldLabel htmlFor="batch-name">Name</FieldLabel>
        <Input
          id="batch-name"
          value={name}
          maxLength={64}
          onChange={(e) => setName(e.target.value)}
          {...invalidProps(errors.name && "batch-name-error")}
        />
        <FieldError id="batch-name-error">{errors.name}</FieldError>
      </Field>
      <Field data-invalid={startReason !== undefined || ended !== null || undefined}>
        <FieldLabel htmlFor="batch-start">Start time</FieldLabel>
        <Input
          id="batch-start"
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          {...invalidProps(startReason && "batch-start-error", ended !== null && "batch-start-conflict")}
        />
        <FieldError id="batch-start-error">{startReason}</FieldError>
        {ended !== null && (
          <FieldError id="batch-start-conflict">
            {batch ? "It" : "A new batch runs until you end it, so it"} must start after {conflictLink} ended (
            {new Date(ended).toLocaleString()}).
          </FieldError>
        )}
      </Field>
      <Field>
        <FieldLabel htmlFor="batch-strain">Yeast strain (optional)</FieldLabel>
        <NativeSelect
          id="batch-strain"
          value={yeast.yeastId}
          onChange={(e) => setYeast(pickStrain(yeast, props.strains.find((s) => s.id === e.target.value)))}
          aria-describedby="batch-strain-help"
        >
          <NativeSelectOption value="">Not from the catalog</NativeSelectOption>
          {props.strains.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {s.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id="batch-strain-help">Fills in the yeast name and range. You can change them.</FieldDescription>
      </Field>
      <Field data-invalid={errors.yeastName !== undefined || undefined}>
        <FieldLabel htmlFor="batch-yeast">Yeast (optional)</FieldLabel>
        <Input
          id="batch-yeast"
          value={yeast.yeastName}
          maxLength={64}
          onChange={(e) => setYeast(renameYeast(yeast, e.target.value))}
          {...invalidProps(errors.yeastName && "batch-yeast-error")}
        />
        <FieldError id="batch-yeast-error">{errors.yeastName}</FieldError>
      </Field>
      <FieldSet>
        <FieldLegend variant="label">Yeast temperature range (optional)</FieldLegend>
        <FieldDescription>Sets the &quot;Too warm&quot; / &quot;Too cold&quot; status.</FieldDescription>
        <div className="grid grid-cols-2 gap-4">
          <Field data-invalid={errors.yeastMin !== undefined || undefined}>
            <FieldLabel htmlFor="batch-yeast-min">Min °C</FieldLabel>
            <Input
              id="batch-yeast-min"
              type="number"
              step="any"
              inputMode="decimal"
              value={yeast.yeastMin}
              onChange={(e) => setYeast({ ...yeast, yeastMin: e.target.value })}
              {...invalidProps(errors.yeastMin && "batch-yeast-min-error")}
            />
            <FieldError id="batch-yeast-min-error">{errors.yeastMin}</FieldError>
          </Field>
          <Field data-invalid={errors.yeastMax !== undefined || undefined}>
            <FieldLabel htmlFor="batch-yeast-max">Max °C</FieldLabel>
            <Input
              id="batch-yeast-max"
              type="number"
              step="any"
              inputMode="decimal"
              value={yeast.yeastMax}
              onChange={(e) => setYeast({ ...yeast, yeastMax: e.target.value })}
              {...invalidProps(errors.yeastMax && "batch-yeast-max-error")}
            />
            <FieldError id="batch-yeast-max-error">{errors.yeastMax}</FieldError>
          </Field>
        </div>
      </FieldSet>
      <FieldError>{errors.form}</FieldError>
      {conflict !== null && conflict.endedAt === null && (
        <FieldError>{conflictLink} is already running on this device.</FieldError>
      )}
    </FormLayout>
  );
}
