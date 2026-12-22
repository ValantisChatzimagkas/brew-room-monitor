/**
 * The props that mark a control invalid and point it at its error text. Pass `message && "<id>"` for each
 * error element a control can show: the attributes exist only while one is rendered.
 */
export function invalidProps(...errorIds: (string | false | null | undefined)[]) {
  const ids = errorIds.filter(Boolean);
  return ids.length === 0 ? {} : { "aria-invalid": true, "aria-describedby": ids.join(" ") };
}
