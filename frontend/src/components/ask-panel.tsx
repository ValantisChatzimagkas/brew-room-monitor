"use client";

import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Textarea } from "@/components/ui/textarea";
import { ANSWER_CUT_OFF, askErrorText, QUESTION_MAX_CHARS } from "@/lib/assistant";

type Exchange = { question: string; answer: string; cutOff: boolean };

/**
 * One question about the batch and its answer, streamed in as it is written. A new question replaces the
 * previous pair: the model sees no earlier questions, so the page doesn't show them either.
 */
export function AskPanel({ batchId }: { batchId: number }) {
  const [question, setQuestion] = useState("");
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answering, setAnswering] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const asked = question.trim();
    if (asked === "") {
      setError(askErrorText(422));
      return;
    }
    setError(null);
    setExchange(null);
    setAnswering(true);
    try {
      await ask(asked);
    } finally {
      setAnswering(false);
    }
  }

  async function ask(asked: string) {
    let response: Response;
    try {
      response = await fetch(`/batches/${batchId}/ask/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: asked }),
        redirect: "manual",
      });
    } catch {
      setError(askErrorText(0));
      return;
    }
    // The session ended: the handler redirects to sign-in, which a reload follows.
    if (response.type === "opaqueredirect") {
      window.location.reload();
      return;
    }
    if (!response.ok || response.body === null) {
      setError(askErrorText(response.status));
      return;
    }
    setExchange({ question: asked, answer: "", cutOff: false });
    setQuestion("");
    const append = (text: string) => setExchange((e) => e && { ...e, answer: e.answer + text });
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        append(decoder.decode(value, { stream: true }));
      }
      append(decoder.decode());
    } catch {
      // The backend aborts an answer it couldn't finish: keep what arrived, say it is incomplete.
      setExchange((e) => e && { ...e, cutOff: true });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {exchange && (
        <div className="h-96 rounded-lg border">
          <MessageScrollerProvider>
            <MessageScroller>
              <MessageScrollerViewport>
                <MessageScrollerContent className="p-4">
                  <MessageScrollerItem>
                    <Message align="end">
                      <MessageContent className="w-fit rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">
                        {exchange.question}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                  <MessageScrollerItem scrollAnchor>
                    <Message>
                      <MessageContent className="whitespace-pre-wrap">
                        {exchange.answer || (answering ? "…" : "")}
                        {exchange.cutOff && <p className="text-muted-foreground">{ANSWER_CUT_OFF}</p>}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                </MessageScrollerContent>
              </MessageScrollerViewport>
            </MessageScroller>
          </MessageScrollerProvider>
        </div>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field data-invalid={error !== null || undefined}>
          <FieldLabel htmlFor="question">Your question</FieldLabel>
          <Textarea
            id="question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={QUESTION_MAX_CHARS}
            placeholder="Is my batch in range?"
            aria-invalid={error !== null || undefined}
          />
          <FieldError>{error}</FieldError>
        </Field>
        <div>
          <Button type="submit" disabled={answering}>
            Ask
          </Button>
        </div>
      </form>
    </div>
  );
}
