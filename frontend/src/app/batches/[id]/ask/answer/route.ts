import { getApi } from "@/lib/api/client";
import { parseAskRequest } from "@/lib/assistant";
import { parseId } from "@/lib/history";

/**
 * Streams the answer to a question about a batch. The first Route Handler doing real work: the browser
 * never calls the backend, so this forwards the question with the user's token and passes the text
 * through as it arrives. A public, paid POST: it re-checks the session first and accepts JSON only.
 */
export async function POST(request: Request, ctx: RouteContext<"/batches/[id]/ask/answer">): Promise<Response> {
  const api = await getApi();
  const id = parseId((await ctx.params).id);
  if (id === null) return new Response(null, { status: 404 });
  const parsed = parseAskRequest(
    request.headers.get("content-type"),
    await request.json().catch(() => undefined),
  );
  if ("status" in parsed) return new Response(null, { status: parsed.status });

  const { data, response } = await api.POST("/api/v1/batches/{batch_id}/ask", {
    params: { path: { batch_id: id } },
    body: { question: parsed.question },
    parseAs: "stream",
  });
  // Only the status: the backend's detail is not for the browser.
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(data, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
