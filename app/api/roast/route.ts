/**
 * POST /api/roast  { url, lang, tone }  →  text/event-stream of RoastEvent.
 * M5 adds Turnstile, rate limits and the 24 h cache in front of this.
 */
import { z } from "zod";
import { AnalysisError, analyzeSite } from "@/lib/analyze";
import { generateRoast } from "@/lib/roast/claude";
import { fakeRoastEnabled, generateFakeRoast } from "@/lib/roast/fake";
import { LANGS, TONES } from "@/lib/roast/schema";
import { encodeEvent, type RoastEvent } from "@/lib/sse";
import { getStore } from "@/lib/store";

export const maxDuration = 60;

const Body = z.object({
  url: z.string().trim().min(1).max(2048),
  lang: z.enum(LANGS),
  tone: z.enum(TONES),
});

export async function POST(request: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      let closed = false;
      const send = (e: RoastEvent) => {
        if (!closed) controller.enqueue(enc.encode(encodeEvent(e)));
      };
      const t0 = Date.now();
      try {
        const analysis = await analyzeSite(body.url, {
          onProgress: (step, status, info) => send({ type: "step", step, status, info }),
        });

        send({ type: "step", step: "roast", status: "start" });
        const input = {
          domain: analysis.domain,
          lang: body.lang,
          tone: body.tone,
          score: analysis.score.score,
          speedUnknown: analysis.score.speedUnknown,
          findings: analysis.findings,
          facts: analysis.facts,
          screenshot: analysis.psi?.screenshot ?? null,
        };
        const result = fakeRoastEnabled() ? await generateFakeRoast(input) : await generateRoast(input);
        console.info(JSON.stringify({ event: "roast", domain: analysis.domain, kind: result.kind, costUsd: result.costUsd, ms: Date.now() - t0 }));

        if (result.kind !== "roast") {
          send({ type: "step", step: "roast", status: "failed" });
          send({ type: "error", code: result.kind === "blocked_category" ? `category_${result.category}` : result.kind });
          return;
        }
        send({ type: "step", step: "roast", status: "done" });

        send({ type: "step", step: "save", status: "start" });
        const saved = await getStore().save(
          {
            url: analysis.finalUrl,
            domain: analysis.domain,
            lang: body.lang,
            tone: body.tone,
            score: analysis.score.score,
            breakdown: analysis.score.breakdown,
            speedUnknown: analysis.score.speedUnknown,
            findings: analysis.findings.map(({ id, area, status, detail, params }) => ({ id, area, status, detail, params })),
            roast: result.roast,
            hasScreenshot: false,
            model: result.model,
            costUsd: result.costUsd,
            durationMs: Date.now() - t0,
            previousRoastId: null,
          },
          input.screenshot,
        );
        send({ type: "step", step: "save", status: "done" });
        send({ type: "done", id: saved.id });
      } catch (e) {
        if (e instanceof AnalysisError) send({ type: "error", code: e.code });
        else {
          console.error("roast failed", e instanceof Error ? e.message : e);
          send({ type: "error", code: "internal" });
        }
      } finally {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
