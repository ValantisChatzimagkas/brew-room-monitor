/** Mirrors `QUESTION_MAX_CHARS` / `BatchQuestion` in the backend. */
export const QUESTION_MAX_CHARS = 1000;

export const ANSWER_CUT_OFF = "The answer was cut off.";

export const DATA_DISCLOSURE = "Your question and this batch's data are sent to Anthropic to write the answer.";

/** What the brewer reads when asking failed with `status`. */
export function askErrorText(status: number): string {
  switch (status) {
    case 422:
      return `Type a question of up to ${QUESTION_MAX_CHARS} characters.`;
    case 404:
      return "This batch no longer exists.";
    case 503:
      return "The assistant isn't set up.";
    default:
      return "The assistant couldn't answer. Try again.";
  }
}

/**
 * The question from an Ask POST, or the status to refuse it with. JSON only: a cross-site form can't send
 * `application/json` without a preflight, so the 415 is the CSRF guard. The length is the backend's to judge.
 */
export function parseAskRequest(
  contentType: string | null,
  body: unknown,
): { question: string } | { status: 415 | 422 } {
  const mediaType = contentType?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") return { status: 415 };
  if (typeof body !== "object" || body === null || !("question" in body) || typeof body.question !== "string") {
    return { status: 422 };
  }
  return { question: body.question };
}
