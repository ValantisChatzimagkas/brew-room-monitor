"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";

const FAILED = "Couldn't get an answer. Try again.";
const ERRORS: Partial<Record<number, string>> = {
  404: "This batch no longer exists.",
  422: "Enter a question of up to 1000 characters.",
  503: "Ask isn't set up on this server.",
};

type Exchange = { question: string; answer: string; error: string | null };

/** "Ask" button that opens an inline panel: one question about the batch, answered as it is written. */
export function AskBatch({ batchId }: { batchId: number }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ask
      </Button>
    );
  }
  return <AskPanel batchId={batchId} onClose={() => setOpen(false)} />;
}

/** Mounted only while open, so closing drops the exchange and stops the request. */
function AskPanel({ batchId, onClose }: { batchId: number; onClose: () => void }) {
  const [question, setQuestion] = useState("");
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Runs on close, and when Next hides the route in <Activity>, which keeps this state.
  useEffect(
    () => () => {
      request.current?.abort();
      setPending(false);
    },
    [],
  );

  async function ask(asked: string) {
    const controller = new AbortController();
    request.current = controller;
    let answer = "";
    const show = (error: string | null) => setExchange({ question: asked, answer, error });
    setPending(true);
    show(null);
    try {
      const response = await fetch(`/batches/${batchId}/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: asked }),
        redirect: "manual",
        signal: controller.signal,
      });
      // Signed out: the answer is a redirect to sign-in, which a reload follows as a page.
      if (response.type === "opaqueredirect") return window.location.reload();
      if (!response.ok || response.body === null) return show(ERRORS[response.status] ?? FAILED);
      // A stream decoder, because a character such as "°" can be split across two chunks.
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        answer += chunk.value;
        show(null);
      }
    } catch {
      show(FAILED); // the partial answer stays, marked as failed
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const asked = question.trim();
    if (asked !== "" && !pending) void ask(asked);
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <form onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor="ask-question">Question about this batch</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="ask-question"
              value={question}
              maxLength={1000}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={pending}>
              Send
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </Field>
      </form>
      {exchange !== null && (
        <div className="h-80 rounded-lg border p-3">
          <MessageScrollerProvider autoScroll>
            <MessageScroller>
              <MessageScrollerViewport>
                <MessageScrollerContent>
                  <MessageScrollerItem messageId="question">
                    <Message align="end">
                      <MessageContent>
                        <Bubble align="end" variant="muted">
                          <BubbleContent>{exchange.question}</BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                  <MessageScrollerItem messageId="answer">
                    <Message>
                      <MessageContent>
                        {pending && exchange.answer === "" && <p className="text-muted-foreground">Thinking…</p>}
                        <p className="whitespace-pre-wrap">{exchange.answer}</p>
                        {exchange.error !== null && <FieldError>{exchange.error}</FieldError>}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                </MessageScrollerContent>
              </MessageScrollerViewport>
            </MessageScroller>
          </MessageScrollerProvider>
        </div>
      )}
    </div>
  );
}
