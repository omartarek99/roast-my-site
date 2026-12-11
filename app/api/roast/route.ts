/**
 * POST /api/roast  { url, lang, tone, turnstileToken?, previousRoastId? }  →  text/event-stream of RoastEvent.
 *
 * In front of the stream (plain JSON errors): Turnstile, URL validation, the 24 h cache
 * (hits are free and don't count against limits), then per-IP limits and the daily cap.
 * A re-roast (previousRoastId) skips the cache and links to the earlier roast.
 */
import { z } from "zod";
import { AnalysisError, analyzeSite } from "@/lib/analyze";
import { cacheKey, CACHE_TTL_SECONDS, checkRoastLimits, clientIp, getLimits, type Limits } from "@/lib/limits";
import { generateRoast } from "@/lib/roast/claude";
import { fakeRoastEnabled, generateFakeRoast } from "@/lib/roast/fake";
import { LANGS, TONES } from "@/lib/roast/schema";
import { encodeEvent, type RoastEvent } from "@/lib/sse";
import { getStore, ID_RE } from "@/lib/store";
import { verifyTurnstile } from "@/lib/turnstile";
import { normalizeUrl, UrlSafetyError } from "@/lib/url-safety";

export const maxDuration = 60;

const Body = z.object({
  url: z.string().trim().min(1).max(2048),
  lang: z.enum(LANGS),
  tone: z.enum(TONES),
  turnstileToken: z.string().max(2048).optional(),
  previousRoastId: z.string().regex(ID_RE).optional(),
});

const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-store, no-transform",
  "x-accel-buffering": "no",
};

export async function POST(request: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  let limits: Limits;
  try {
    limits = getLimits();
  } catch (err) {
    console.error(JSON.stringify({ event: "limits_unavailable", message: String(err) }));
    return Response.json({ error: "unavailable" }, { status: 503 });
  }

  const human = await verifyTurnstile(body.turnstileToken, ip);
  if (!human.ok) {
    console.warn(JSON.stringify({ event: "turnstile_failed", reason: human.reason }));
    return Response.json({ error: "verification_failed" }, { status: 403 });
  }

  let normalized: string;
  let domain: string;
  try {
    const n = normalizeUrl(body.url);
    normalized = n.url.href;
    domain = n.domain;
  } catch (err) {
    return Response.json({ error: err instanceof UrlSafetyError ? err.code : "invalid_url" }, { status: 400 });
  }

  const store = await getStore();
  const key = cacheKey(normalized, body.lang, body.tone);
  if (!body.previousRoastId) {
    const cachedId = await limits.kv.get(key).catch(() => null);
    if (cachedId && ID_RE.test(cachedId) && (await store.get(cachedId))) {
      console.info(JSON.stringify({ event: "roast_cache_hit", domain }));
      return new Response(encodeEvent({ type: "done", id: cachedId }), { headers: SSE_HEADERS });
    }
  }

  const gate = await checkRoastLimits(limits, ip);
  if (!gate.ok) {
    console.info(JSON.stringify({ event: "roast_limited", code: gate.code }));
    return Response.json(
      { error: gate.code, retryAfterSec: gate.retryAfterSec },
      { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } },
    );
  }

  const previous = body.previousRoastId ? await store.get(body.previousRoastId) : null;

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
        const saved = await store.save(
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
            model: result.model,
            costUsd: result.costUsd,
            durationMs: Date.now() - t0,
            previousRoastId: previous && previous.domain === analysis.domain ? previous.id : null,
          },
          input.screenshot,
        );
        await limits.kv.set(key, saved.id, CACHE_TTL_SECONDS).catch(() => undefined);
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

  return new Response(stream, { headers: SSE_HEADERS });
}
