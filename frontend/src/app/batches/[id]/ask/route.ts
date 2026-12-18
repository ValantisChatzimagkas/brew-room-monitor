import { getApi } from "@/lib/api/client";
import { parseId } from "@/lib/history";

/**
 * Streams the answer to a question about a batch from the API to the Ask panel. A Route Handler, not a
 * Server Action, because an action's result can't reach the page piece by piece. Like an action it is a
 * public POST endpoint.
 */
export async function POST(request: Request, ctx: RouteContext<"/batches/[id]/ask">) {
  const api = await getApi(); // first: the session check, before any of the body is read
  const id = parseId((await ctx.params).id);
  if (id === null) return new Response(null, { status: 404 });
  // A cross-site form can't send this content type, so it can't ask with the user's cookie.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || !("question" in body) || typeof body.question !== "string") {
    return new Response(null, { status: 422 });
  }

  const { response } = await api.POST("/api/v1/batches/{batch_id}/ask", {
    params: { path: { batch_id: id } },
    body: { question: body.question },
    parseAs: "stream",
    signal: request.signal,
  });
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    // The proxy's session refresh usually replaces cache-control with its own no-store. Next then gzips the
    // stream, flushing each chunk, so the text still arrives as it is written.
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store, no-transform" },
  });
}
