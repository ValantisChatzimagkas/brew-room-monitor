/** The Ask conversation: what the panel keeps, what it sends back and what the Route Handler accepts. */
import type { AskTurn } from "@/lib/api/client";

/** One question and its answer as shown; `error` marks a request that failed. */
export type Exchange = { question: string; answer: string; error: string | null };

export const SUGGESTED_QUESTIONS = [
  "Is my batch in range?",
  "What happened on day 2?",
  "How does this compare with my earlier batches?",
];

// The API's bounds on `history` (AskRequest): over either one is a 422.
const MAX_HISTORY = 10;
const MAX_ANSWER_CHARS = 20_000;

/** The earlier turns to send with the next question: exchanges that got an answer, oldest first. */
export function askHistory(exchanges: readonly Exchange[]): AskTurn[] {
  return exchanges
    .filter((e) => e.error === null && e.answer.trim() !== "")
    .map((e) => ({
      question: e.question,
      // The cut can split a surrogate pair, and the API refuses the lone half.
      answer: e.answer.slice(0, MAX_ANSWER_CHARS).replace(/[\uD800-\uDBFF]$/, ""),
    }));
}

/** No further question fits: its history would be over the API's limit. */
export function conversationFull(exchanges: readonly Exchange[]): boolean {
  return askHistory(exchanges).length > MAX_HISTORY;
}

/** The panel's request body, shape only (the API owns the bounds); null when it is something else. */
export function parseAskBody(body: unknown): { question: string; history: AskTurn[] } | null {
  if (typeof body !== "object" || body === null || !("question" in body) || typeof body.question !== "string") {
    return null;
  }
  const raw: unknown = "history" in body ? body.history : [];
  if (!Array.isArray(raw)) return null;
  const items: unknown[] = raw;
  const history: AskTurn[] = [];
  for (const item of items) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("question" in item) ||
      typeof item.question !== "string" ||
      !("answer" in item) ||
      typeof item.answer !== "string"
    ) {
      return null;
    }
    history.push({ question: item.question, answer: item.answer });
  }
  return { question: body.question, history };
}
