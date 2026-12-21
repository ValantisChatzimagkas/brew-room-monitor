"use client";

import { type FormEvent, Fragment, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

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
import { askHistory, conversationFull, type Exchange, SUGGESTED_QUESTIONS } from "@/lib/ask";

const FAILED = "Couldn't get an answer. Try again.";
const ERRORS: Partial<Record<number, string>> = {
  404: "This batch no longer exists.",
  422: "Enter a question of up to 1000 characters.",
  503: "Ask isn't set up on this server.",
};

/** "Ask" button that opens an inline panel: a conversation about the batch, answered as it is written. */
export function AskBatch({ batchId }: { batchId: number }) {
  const [open, setOpen] = useState(false);
  const askButton = useRef<HTMLButtonElement>(null);
  if (!open) {
    return (
      <Button ref={askButton} variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ask
      </Button>
    );
  }
  return (
    <AskPanel
      batchId={batchId}
      onClose={() => {
        // The Ask button exists only once the panel has unmounted, so focus it after a synchronous re-render.
        flushSync(() => setOpen(false));
        askButton.current?.focus();
      }}
    />
  );
}

/** Mounted only while open, so closing drops the conversation and stops the request. */
function AskPanel({ batchId, onClose }: { batchId: number; onClose: () => void }) {
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Runs on close, and when Next hides the route in <Activity>, which keeps this state.
  useEffect(
    () => () => {
      request.current?.abort();
      setPending(false);
    },
    [],
  );

  // Not while the last answer is still arriving: it may yet fail and not count.
  const full = !pending && conversationFull(exchanges);

  async function ask(asked: string) {
    const controller = new AbortController();
    request.current = controller;
    const history = askHistory(exchanges);
    let answer = "";
    const show = (error: string | null) => setExchanges([...exchanges, { question: asked, answer, error }]);
    setQuestion("");
    setPending(true);
    show(null);
    try {
      const response = await fetch(`/batches/${batchId}/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: asked, history }),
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
    if (asked !== "" && !pending && !full) void ask(asked);
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <form onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor="ask-question">Question about this batch</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="ask-question"
              ref={input}
              // The panel mounts only on the "Ask" click, which removes the button that had focus.
              autoFocus
              value={question}
              maxLength={1000}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={pending || full}>
              Send
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </Field>
      </form>
      {exchanges.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((suggested) => (
            <Button
              key={suggested}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                // This button is removed when the chat view replaces it, so move focus off it first.
                input.current?.focus();
                void ask(suggested);
              }}
            >
              {suggested}
            </Button>
          ))}
        </div>
      ) : (
        <div className="h-80 rounded-lg border p-3">
          <MessageScrollerProvider autoScroll>
            <MessageScroller>
              <MessageScrollerViewport>
                <MessageScrollerContent>
                  {/* Turns are only ever appended, so the position identifies one. */}
                  {exchanges.map((exchange, index) => (
                    <Fragment key={index}>
                      <MessageScrollerItem messageId={`question-${index}`} scrollAnchor>
                        <Message align="end">
                          <MessageContent>
                            <Bubble align="end" variant="muted">
                              <BubbleContent>{exchange.question}</BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                      <MessageScrollerItem messageId={`answer-${index}`}>
                        <Message>
                          <MessageContent>
                            {pending && index === exchanges.length - 1 && exchange.answer === "" && (
                              <p className="text-muted-foreground">Thinking…</p>
                            )}
                            <p className="whitespace-pre-wrap">{exchange.answer}</p>
                            {exchange.error !== null && <FieldError>{exchange.error}</FieldError>}
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    </Fragment>
                  ))}
                </MessageScrollerContent>
              </MessageScrollerViewport>
            </MessageScroller>
          </MessageScrollerProvider>
        </div>
      )}
      {full && <p className="text-muted-foreground">This conversation is full. Close Ask to start a new one.</p>}
    </div>
  );
}
